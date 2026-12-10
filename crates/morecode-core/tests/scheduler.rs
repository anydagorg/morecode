//! The run scheduler: admission, FIFO order, core assignment, cancellation and settings changes,
//! with a state-machine property test over the real (threaded) scheduler.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use morecode_core::resources::{Limits, LimitsError, LimitsUpdate, Machine, load_limits};
use morecode_core::scheduler::{
    CancelReason, Event, Failure, JobHandle, JobId, JobStatus, Listener, Outcome, Scheduler,
    SubmitError,
};
use morecode_core::store::{DataDir, Store};
use proptest::prelude::*;
use tempfile::TempDir;

const LONG: Duration = Duration::from_secs(30);

fn machine() -> Machine {
    Machine::new(0..8, 16 * 1024)
}

fn limits(workers: u32, memory_budget_mb: u64) -> Limits {
    Limits {
        workers,
        memory_budget_mb,
    }
}

/// A job that runs until told to finish (a send on `finish`), and with [`submit`] also until
/// cancelled.
struct Controlled {
    handle: JobHandle,
    finish: Sender<()>,
    memory_mb: u64,
}

/// A job that returns when told to or when cancelled.
fn submit(scheduler: &Scheduler, memory_mb: u64) -> Result<Controlled, SubmitError> {
    submit_job(scheduler, memory_mb, true)
}

/// A job that returns only when told to, cancelled or not: it holds its slots until then.
fn submit_stubborn(scheduler: &Scheduler, memory_mb: u64) -> Result<Controlled, SubmitError> {
    submit_job(scheduler, memory_mb, false)
}

fn submit_job(
    scheduler: &Scheduler,
    memory_mb: u64,
    stops_on_cancel: bool,
) -> Result<Controlled, SubmitError> {
    let (finish, finished) = mpsc::channel::<()>();
    let on_cancel = finish.clone();
    let handle = scheduler.submit(memory_mb, move |ctx| {
        if stops_on_cancel {
            ctx.cancel_token().on_cancel(move || {
                let _ = on_cancel.send(());
            });
        }
        let _ = finished.recv();
    })?;
    Ok(Controlled {
        handle,
        finish,
        memory_mb,
    })
}

fn finish(job: &Controlled) -> Outcome {
    job.finish.send(()).unwrap();
    job.handle.wait_timeout(LONG).expect("the job ends")
}

fn events() -> (Listener, Arc<Mutex<Vec<Event>>>) {
    let log = Arc::new(Mutex::new(Vec::new()));
    let sink = log.clone();
    let listener: Listener =
        Arc::new(move |event: &Event| sink.lock().unwrap().push(event.clone()));
    (listener, log)
}

#[test]
fn jobs_run_on_distinct_cores_up_to_the_worker_count() {
    let scheduler = Scheduler::new(machine(), limits(3, 3 * 1024)).unwrap();
    let jobs: Vec<_> = (0..5).map(|_| submit(&scheduler, 512).unwrap()).collect();

    let cores: Vec<_> = jobs[..3]
        .iter()
        .map(|j| j.handle.cores().expect("running"))
        .collect();
    assert_eq!(cores, vec![vec![0], vec![1], vec![2]]);
    assert_eq!(jobs[3].handle.status(), JobStatus::Queued { position: 0 });
    assert_eq!(jobs[4].handle.status(), JobStatus::Queued { position: 1 });

    assert_eq!(finish(&jobs[1]), Outcome::Finished);
    assert_eq!(jobs[3].handle.cores(), Some(vec![1]));
    assert_eq!(jobs[4].handle.status(), JobStatus::Queued { position: 0 });

    for job in [&jobs[0], &jobs[2], &jobs[3], &jobs[4]] {
        assert_eq!(finish(job), Outcome::Finished);
    }
    let snapshot = scheduler.snapshot();
    assert_eq!((snapshot.used_workers, snapshot.reserved_mb), (0, 0));
}

#[test]
fn a_job_needing_more_memory_takes_several_slots() {
    let scheduler = Scheduler::new(machine(), limits(4, 2048)).unwrap();
    let big = submit(&scheduler, 1000).unwrap();
    match big.handle.status() {
        JobStatus::Running {
            cores, reserved_mb, ..
        } => {
            assert_eq!(cores, vec![0, 1]);
            assert_eq!(reserved_mb, 1024);
        }
        other => panic!("not running: {other:?}"),
    }
    let small = submit(&scheduler, 100).unwrap();
    let bigger = submit(&scheduler, 1500).unwrap();
    let last = submit(&scheduler, 100).unwrap();
    assert_eq!(small.handle.cores(), Some(vec![2]));
    // 3 of 4 slots are taken; `bigger` needs 3 and waits, and `last` waits behind it.
    assert_eq!(bigger.handle.status(), JobStatus::Queued { position: 0 });
    assert_eq!(last.handle.status(), JobStatus::Queued { position: 1 });

    finish(&small);
    assert!(matches!(bigger.handle.status(), JobStatus::Queued { .. }));
    finish(&big);
    assert_eq!(bigger.handle.cores(), Some(vec![0, 1, 2]));
    assert_eq!(last.handle.cores(), Some(vec![3]));
    finish(&bigger);
    finish(&last);
}

#[test]
fn a_job_bigger_than_the_budget_is_refused_at_submit() {
    let scheduler = Scheduler::new(machine(), limits(2, 1024)).unwrap();
    let error = scheduler.submit(1025, |_| {}).unwrap_err();
    assert_eq!(
        error,
        SubmitError::TooBig {
            memory_mb: 1025,
            budget_mb: 1024
        }
    );
    assert!(scheduler.snapshot().queued.is_empty());
}

#[test]
fn limits_beyond_the_machine_are_refused() {
    assert!(matches!(
        Scheduler::new(machine(), limits(9, 1024)),
        Err(LimitsError::Workers { value: 9, .. })
    ));
    let scheduler = Scheduler::new(machine(), limits(2, 1024)).unwrap();
    assert!(matches!(
        scheduler.set_limits(limits(2, 1 << 30)),
        Err(LimitsError::MemoryBudget { .. })
    ));
    assert_eq!(scheduler.limits(), limits(2, 1024));
}

#[test]
fn cancelling_a_queued_job_removes_it_and_lets_the_next_start() {
    let scheduler = Scheduler::new(machine(), limits(2, 1024)).unwrap();
    let small = submit(&scheduler, 100).unwrap();
    let big = submit(&scheduler, 1024).unwrap();
    let after = submit(&scheduler, 100).unwrap();
    assert!(matches!(
        big.handle.status(),
        JobStatus::Queued { position: 0 }
    ));
    assert!(matches!(
        after.handle.status(),
        JobStatus::Queued { position: 1 }
    ));

    assert!(scheduler.cancel(big.handle.id()));
    assert_eq!(
        big.handle.outcome(),
        Some(Outcome::Cancelled(CancelReason::Requested))
    );
    assert_eq!(after.handle.cores(), Some(vec![1]));
    assert!(!scheduler.cancel(big.handle.id()), "already ended");
    finish(&small);
    finish(&after);
}

#[test]
fn cancelling_a_running_job_signals_it_and_frees_its_slots_when_it_returns() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let (stop_tx, stop_rx) = mpsc::channel::<()>();
    let (seen_tx, seen_rx) = mpsc::channel::<bool>();
    let running = scheduler
        .submit(100, move |ctx| {
            let _ = stop_rx.recv();
            seen_tx.send(ctx.is_cancelled()).unwrap();
        })
        .unwrap();
    let waiting = submit(&scheduler, 100).unwrap();

    assert!(running.cancel());
    assert!(matches!(
        running.status(),
        JobStatus::Running {
            cancelling: true,
            ..
        }
    ));
    // Still holding its slot until it returns.
    assert!(matches!(waiting.handle.status(), JobStatus::Queued { .. }));

    stop_tx.send(()).unwrap();
    assert!(
        seen_rx.recv_timeout(LONG).unwrap(),
        "the job saw the cancel"
    );
    assert_eq!(
        running.wait_timeout(LONG),
        Some(Outcome::Cancelled(CancelReason::Requested))
    );
    assert_eq!(waiting.handle.cores(), Some(vec![0]));
    finish(&waiting);
}

#[test]
fn new_limits_apply_to_jobs_that_start_afterwards() {
    let scheduler = Scheduler::new(machine(), limits(4, 4096)).unwrap();
    let running: Vec<_> = (0..4).map(|_| submit(&scheduler, 512).unwrap()).collect();
    let next = submit(&scheduler, 512).unwrap();
    let huge = submit(&scheduler, 3000).unwrap();

    scheduler.set_limits(limits(2, 2048)).unwrap();
    assert_eq!(
        huge.handle.outcome(),
        Some(Outcome::Cancelled(CancelReason::TooBig {
            memory_mb: 3000,
            budget_mb: 2048
        }))
    );
    // The four running jobs keep their slots, above the new limit of 2.
    let snapshot = scheduler.snapshot();
    assert_eq!(snapshot.used_workers, 4);
    assert!(snapshot.running.iter().all(|r| r.limits == limits(4, 4096)));

    finish(&running[0]);
    finish(&running[1]);
    assert!(matches!(next.handle.status(), JobStatus::Queued { .. }));
    finish(&running[2]);
    // One old job holds 1 slot and 1024 MB; `next` needs 1 slot and 1024 MB under the new limits.
    assert_eq!(
        next.handle.status(),
        JobStatus::Running {
            cores: vec![0],
            reserved_mb: 1024,
            cancelling: false
        }
    );
    finish(&running[3]);
    finish(&next);
}

#[test]
fn a_panicking_job_fails_and_frees_its_slots() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let panicking = scheduler
        .submit(100, |_| panic!("the job panicked on purpose"))
        .unwrap();
    assert_eq!(
        panicking.wait_timeout(LONG),
        Some(Outcome::Failed(Failure::Panicked))
    );
    let next = submit(&scheduler, 100).unwrap();
    assert_eq!(next.handle.cores(), Some(vec![0]));
    finish(&next);
}

#[test]
fn shutdown_cancels_everything_and_refuses_new_jobs() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let running = submit(&scheduler, 100).unwrap();
    let waiting = submit(&scheduler, 100).unwrap();
    scheduler.shutdown();
    assert_eq!(
        waiting.handle.outcome(),
        Some(Outcome::Cancelled(CancelReason::ShutDown))
    );
    assert_eq!(
        running.handle.wait_timeout(LONG),
        Some(Outcome::Cancelled(CancelReason::ShutDown))
    );
    assert_eq!(
        scheduler.submit(1, |_| {}).unwrap_err(),
        SubmitError::ShutDown
    );
}

#[test]
fn the_listener_hears_every_change_in_order() {
    let (listener, log) = events();
    let scheduler = Scheduler::with_listener(machine(), limits(1, 1024), listener).unwrap();
    let a = submit(&scheduler, 100).unwrap();
    let b = submit(&scheduler, 100).unwrap();
    let c = submit(&scheduler, 100).unwrap();
    finish(&a);
    b.handle.cancel();
    b.handle.wait_timeout(LONG).unwrap();
    finish(&c);
    let (a, b, c) = (a.handle.id(), b.handle.id(), c.handle.id());
    let started = |id| Event::Started {
        id,
        cores: vec![0],
        reserved_mb: 1024,
    };
    assert_eq!(
        *log.lock().unwrap(),
        vec![
            Event::Queued { id: a, position: 0 },
            started(a),
            Event::Queued { id: b, position: 0 },
            Event::Queued { id: c, position: 1 },
            Event::Ended {
                id: a,
                outcome: Outcome::Finished
            },
            started(b),
            Event::Queued { id: c, position: 0 },
            Event::Ended {
                id: b,
                outcome: Outcome::Cancelled(CancelReason::Requested)
            },
            started(c),
            Event::Ended {
                id: c,
                outcome: Outcome::Finished
            },
        ]
    );
}

#[test]
fn a_cancelled_job_that_panics_still_fails() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let job = scheduler
        .submit(100, |ctx| {
            ctx.cancel_token().wait_timeout(LONG);
            panic!("the job panicked on purpose");
        })
        .unwrap();
    job.cancel();
    assert_eq!(
        job.wait_timeout(LONG),
        Some(Outcome::Failed(Failure::Panicked))
    );
}

#[test]
fn raising_the_limits_starts_a_queued_job() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let running = submit(&scheduler, 100).unwrap();
    let waiting = submit(&scheduler, 100).unwrap();
    assert_eq!(waiting.handle.status(), JobStatus::Queued { position: 0 });

    scheduler.set_limits(limits(2, 2048)).unwrap();
    assert_eq!(
        waiting.handle.status(),
        JobStatus::Running {
            cores: vec![1],
            reserved_mb: 1024,
            cancelling: false
        }
    );
    finish(&running);
    finish(&waiting);
}

#[test]
fn a_panicking_listener_wedges_nothing() {
    for panic_on in ["Queued", "Started", "Ended"] {
        let listener: Listener = Arc::new(move |event: &Event| {
            let name = match event {
                Event::Queued { .. } => "Queued",
                Event::Started { .. } => "Started",
                Event::Ended { .. } => "Ended",
            };
            assert_ne!(name, panic_on, "the listener panicked on purpose");
        });
        let scheduler = Scheduler::with_listener(machine(), limits(1, 1024), listener).unwrap();
        let first = submit(&scheduler, 100).expect("submit returns");
        let second = submit(&scheduler, 100).expect("submit returns");
        assert_eq!(finish(&first), Outcome::Finished, "listener on {panic_on}");
        assert_eq!(
            second.handle.cores(),
            Some(vec![0]),
            "listener on {panic_on}"
        );
        assert_eq!(finish(&second), Outcome::Finished, "listener on {panic_on}");
        let snapshot = scheduler.snapshot();
        assert_eq!((snapshot.used_workers, snapshot.reserved_mb), (0, 0));
    }
}

#[test]
fn cancel_callbacks_are_dropped_when_the_job_ends() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let (result_tx, result_rx) = mpsc::channel::<&str>();
    let handle = scheduler
        .submit(100, move |ctx| {
            // As a runner would: the callback holds the result sender, to report the cancel.
            let tx = result_tx.clone();
            ctx.cancel_token().on_cancel(move || {
                let _ = tx.send("cancelled");
            });
            result_tx.send("done").unwrap();
        })
        .unwrap();
    assert_eq!(handle.wait_timeout(LONG), Some(Outcome::Finished));
    assert_eq!(result_rx.recv(), Ok("done"));
    // The handle is still alive, but nothing holds a sender any more.
    assert_eq!(
        result_rx.recv_timeout(LONG),
        Err(mpsc::RecvTimeoutError::Disconnected)
    );
    assert!(!handle.cancel(), "the job has ended");
}

#[test]
fn a_job_ends_only_after_its_cancel_callbacks_return() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let callback_done = Arc::new(AtomicBool::new(false));
    let (registered_tx, registered_rx) = mpsc::channel::<()>();
    let done = callback_done.clone();
    let job = scheduler
        .submit(100, move |ctx| {
            ctx.cancel_token().on_cancel(move || {
                // Slow, like killing and reaping a process group.
                thread::sleep(Duration::from_millis(200));
                done.store(true, Ordering::SeqCst);
            });
            registered_tx.send(()).unwrap();
            // Returns as soon as the flag is set, while the callback still runs.
            ctx.cancel_token().wait_timeout(LONG);
        })
        .unwrap();
    registered_rx.recv_timeout(LONG).unwrap();
    let canceller = job.clone();
    let cancelling = thread::spawn(move || canceller.cancel());
    assert_eq!(
        job.wait_timeout(LONG),
        Some(Outcome::Cancelled(CancelReason::Requested))
    );
    assert!(
        callback_done.load(Ordering::SeqCst),
        "the job ended while its cancel callback was running"
    );
    assert!(cancelling.join().unwrap());
}

#[test]
fn job_ids_convert_to_and_from_numbers() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let job = submit_stubborn(&scheduler, 100).unwrap();
    let id = job.handle.id();
    let text = id.to_string();
    let parsed: JobId = text.parse().unwrap();
    assert_eq!(parsed, id);
    assert_eq!(JobId::from(id.get()), id);
    assert_eq!(u64::from(id), id.get());
    assert!("seven".parse::<JobId>().is_err());
    assert!("-1".parse::<JobId>().is_err());

    assert!(scheduler.status(parsed).is_some());
    assert_eq!(scheduler.status(JobId::from(999)), None);
    assert!(!scheduler.cancel(JobId::from(999)));
    assert!(scheduler.cancel(parsed));
    assert_eq!(finish(&job), Outcome::Cancelled(CancelReason::Requested));
}

#[test]
fn save_limits_stores_and_applies_in_one_step() {
    let tmp = TempDir::new().unwrap();
    let store = Store::open(DataDir::new(tmp.path())).unwrap();
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let applied = scheduler
        .save_limits(
            &store,
            LimitsUpdate {
                workers: Some(3),
                memory_budget_mb: None,
            },
        )
        .unwrap();
    assert_eq!(applied.workers, 3);
    assert_eq!(scheduler.limits(), applied);
    assert_eq!(load_limits(&store, scheduler.machine()).unwrap(), applied);

    let refused = scheduler.save_limits(
        &store,
        LimitsUpdate {
            workers: Some(99),
            memory_budget_mb: None,
        },
    );
    assert!(refused.is_err());
    assert_eq!(scheduler.limits(), applied);
    assert_eq!(load_limits(&store, scheduler.machine()).unwrap(), applied);
}

#[derive(Debug, Clone)]
enum Op {
    Submit(u64),
    /// Cancel the job at this index of all jobs submitted so far (modulo their number).
    Cancel(usize),
    /// Let the running job at this index (modulo their number) return.
    Finish(usize),
    SetLimits(u32, u64),
    Shutdown,
}

fn op() -> impl Strategy<Value = Op> {
    prop_oneof![
        8 => (0u64..=5000).prop_map(Op::Submit),
        4 => any::<usize>().prop_map(Op::Cancel),
        6 => any::<usize>().prop_map(Op::Finish),
        4 => (1u32..=8, 256u64..=4096).prop_map(|(w, b)| Op::SetLimits(w, b)),
        // Raising the limits while jobs wait must start them at once: make that common.
        2 => Just(Op::SetLimits(8, 8192)),
        1 => Just(Op::Shutdown),
    ]
}

/// Where the model says a job is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Model {
    Queued,
    /// Started, and its closure has not returned; `cancel` is why it was asked to stop (the
    /// first reason counts).
    Running {
        cancel: Option<CancelReason>,
    },
    Ended(Outcome),
}

/// The jobs (all stubborn: they return only when the test lets them, even once cancelled, so
/// the test sees what happens while a job is cancelling) and what the model expects of each.
struct Harness {
    jobs: Vec<Controlled>,
    model: Vec<Model>,
    index_of: BTreeMap<JobId, usize>,
}

impl Harness {
    /// Let job `j`, running, return, and check how it ended.
    fn finish(&mut self, j: usize) -> Result<(), TestCaseError> {
        let Model::Running { cancel } = self.model[j] else {
            panic!("job {j} is not running in the model");
        };
        let expected = cancel.map_or(Outcome::Finished, Outcome::Cancelled);
        prop_assert_eq!(finish(&self.jobs[j]), expected);
        self.model[j] = Model::Ended(expected);
        Ok(())
    }

    fn running(&self) -> Vec<usize> {
        (0..self.jobs.len())
            .filter(|j| matches!(self.model[*j], Model::Running { .. }))
            .collect()
    }
}

fn ended_events(log: &Mutex<Vec<Event>>) -> BTreeMap<JobId, Vec<Outcome>> {
    let mut ended: BTreeMap<JobId, Vec<Outcome>> = BTreeMap::new();
    for event in log.lock().unwrap().iter() {
        if let Event::Ended { id, outcome } = event {
            ended.entry(*id).or_default().push(*outcome);
        }
    }
    ended
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 256, ..ProptestConfig::default() })]

    #[test]
    fn the_admission_rule_holds_under_any_sequence(
        initial in (1u32..=8, 256u64..=4096),
        ops in prop::collection::vec(op(), 1..40),
    ) {
        let machine = machine();
        let (listener, log) = events();
        let scheduler =
            Scheduler::with_listener(machine.clone(), limits(initial.0, initial.1), listener)
                .unwrap();
        let mut h = Harness { jobs: Vec::new(), model: Vec::new(), index_of: BTreeMap::new() };
        let mut shut_down = false;
        let mut started: BTreeSet<JobId> = BTreeSet::new();

        for op in ops {
            let limits_now = scheduler.limits();
            match op {
                Op::Submit(memory_mb) => match submit_stubborn(&scheduler, memory_mb) {
                    Ok(job) => {
                        prop_assert!(!shut_down, "a job was queued after shutdown");
                        prop_assert!(memory_mb <= limits_now.memory_budget_mb);
                        h.index_of.insert(job.handle.id(), h.jobs.len());
                        h.jobs.push(job);
                        h.model.push(Model::Queued);
                    }
                    Err(SubmitError::ShutDown) => prop_assert!(shut_down),
                    Err(SubmitError::TooBig { memory_mb: m, budget_mb }) => {
                        prop_assert!(!shut_down);
                        prop_assert_eq!(m, memory_mb);
                        prop_assert_eq!(budget_mb, limits_now.memory_budget_mb);
                        prop_assert!(memory_mb > budget_mb);
                    }
                },
                Op::Cancel(i) if !h.jobs.is_empty() => {
                    let j = i % h.jobs.len();
                    let live = !matches!(h.model[j], Model::Ended(_));
                    prop_assert_eq!(h.jobs[j].handle.cancel(), live);
                    match h.model[j] {
                        Model::Queued => {
                            h.model[j] =
                                Model::Ended(Outcome::Cancelled(CancelReason::Requested));
                        }
                        Model::Running { cancel } => {
                            h.model[j] = Model::Running {
                                cancel: cancel.or(Some(CancelReason::Requested)),
                            };
                        }
                        Model::Ended(_) => {}
                    }
                }
                Op::Cancel(_) => {}
                Op::Finish(i) => {
                    let running = h.running();
                    if !running.is_empty() {
                        h.finish(running[i % running.len()])?;
                    }
                }
                Op::SetLimits(workers, budget) => {
                    scheduler.set_limits(limits(workers, budget)).unwrap();
                    for j in 0..h.jobs.len() {
                        if h.model[j] == Model::Queued && h.jobs[j].memory_mb > budget {
                            h.model[j] = Model::Ended(Outcome::Cancelled(CancelReason::TooBig {
                                memory_mb: h.jobs[j].memory_mb,
                                budget_mb: budget,
                            }));
                        }
                    }
                }
                Op::Shutdown => {
                    scheduler.shutdown();
                    shut_down = true;
                    for model in &mut h.model {
                        *model = match *model {
                            Model::Queued => {
                                Model::Ended(Outcome::Cancelled(CancelReason::ShutDown))
                            }
                            Model::Running { cancel } => Model::Running {
                                cancel: cancel.or(Some(CancelReason::ShutDown)),
                            },
                            ended => ended,
                        };
                    }
                }
            }

            // The model, after every step.
            let snapshot = scheduler.snapshot();
            let running_ids: BTreeSet<JobId> = snapshot.running.iter().map(|r| r.id).collect();
            let queued_ids: BTreeSet<JobId> = snapshot.queued.iter().copied().collect();
            for id in &running_ids {
                let j = h.index_of[id];
                if h.model[j] == Model::Queued {
                    h.model[j] = Model::Running { cancel: None };
                }
            }
            let ended = ended_events(&log);
            for (j, job) in h.jobs.iter().enumerate() {
                let id = job.handle.id();
                match h.model[j] {
                    Model::Queued => {
                        prop_assert!(queued_ids.contains(&id), "job {} left the queue", id);
                        prop_assert!(job.handle.outcome().is_none());
                    }
                    Model::Running { cancel } => {
                        // Slots stay held until the closure returns, cancelled or not.
                        prop_assert!(running_ids.contains(&id), "job {} let go of its slots", id);
                        let cancelling = matches!(
                            job.handle.status(),
                            JobStatus::Running { cancelling: true, .. }
                        );
                        prop_assert_eq!(cancelling, cancel.is_some(), "job {} cancelling", id);
                        prop_assert!(job.handle.outcome().is_none());
                    }
                    Model::Ended(outcome) => {
                        prop_assert!(!queued_ids.contains(&id) && !running_ids.contains(&id));
                        prop_assert_eq!(job.handle.outcome(), Some(outcome));
                    }
                }
                // Exactly one `Ended` per job that ended, none for one that has not.
                let expected: Vec<Outcome> = match h.model[j] {
                    Model::Ended(outcome) => vec![outcome],
                    _ => Vec::new(),
                };
                prop_assert_eq!(
                    ended.get(&id).cloned().unwrap_or_default(),
                    expected,
                    "Ended events of job {}", id
                );
            }

            // The admission rule, after every step.
            let limits = snapshot.limits;
            let mut cores = BTreeSet::new();
            for job in &snapshot.running {
                let memory_mb = h.jobs[h.index_of[&job.id]].memory_mb;
                prop_assert_eq!(job.cores.len() as u64, job.limits.slots_for(memory_mb));
                prop_assert!(job.reserved_mb >= memory_mb);
                for core in &job.cores {
                    prop_assert!(machine.cpus().contains(core));
                    prop_assert!(cores.insert(*core), "core {} is held twice", core);
                }
            }
            let new: Vec<JobId> = running_ids
                .iter()
                .copied()
                .filter(|id| !started.contains(id))
                .collect();
            if !new.is_empty() {
                // Every start in this step happened under the current limits, and nothing ended
                // after it: the totals now are the totals right after the last start.
                prop_assert!(snapshot.used_workers <= u64::from(limits.workers));
                prop_assert!(snapshot.reserved_mb <= limits.memory_budget_mb);
                for id in &new {
                    let job = snapshot.running.iter().find(|r| r.id == *id).unwrap();
                    prop_assert_eq!(job.limits, limits);
                }
                // FIFO: no job starts before one submitted earlier.
                let last = started.iter().next_back().copied();
                prop_assert!(new.iter().all(|id| Some(*id) > last));
            }
            started.extend(new);
            if let (Some(first_queued), Some(last_started)) =
                (snapshot.queued.first(), started.iter().next_back())
            {
                prop_assert!(first_queued > last_started, "a job overtook a waiting one");
            }
            prop_assert_eq!(
                snapshot.used_workers,
                snapshot.running.iter().map(|r| r.cores.len() as u64).sum::<u64>()
            );
            prop_assert_eq!(
                snapshot.reserved_mb,
                snapshot.running.iter().map(|r| r.reserved_mb).sum::<u64>()
            );
            // The head waits only when it does not fit.
            if let Some(head) = snapshot.queued.first() {
                let memory_mb = h.jobs[h.index_of[head]].memory_mb;
                let slots = limits.slots_for(memory_mb);
                prop_assert!(
                    snapshot.used_workers + slots > u64::from(limits.workers)
                        || snapshot.reserved_mb + limits.memory_of_slots(slots)
                            > limits.memory_budget_mb,
                    "the head could start but waits"
                );
            }
        }

        // Shut down and let every running job return: each ends as the model says, once.
        if !shut_down {
            scheduler.shutdown();
            for model in &mut h.model {
                *model = match *model {
                    Model::Queued => Model::Ended(Outcome::Cancelled(CancelReason::ShutDown)),
                    Model::Running { cancel } => Model::Running {
                        cancel: cancel.or(Some(CancelReason::ShutDown)),
                    },
                    ended => ended,
                };
            }
        }
        for j in h.running() {
            h.finish(j)?;
        }
        for (job, model) in h.jobs.iter().zip(&h.model) {
            let Model::Ended(outcome) = model else {
                panic!("every job has ended in the model");
            };
            prop_assert_eq!(job.handle.outcome(), Some(*outcome));
        }
        let snapshot = scheduler.snapshot();
        prop_assert!(snapshot.queued.is_empty() && snapshot.running.is_empty());
        prop_assert_eq!((snapshot.used_workers, snapshot.reserved_mb), (0, 0));
        let ended = ended_events(&log);
        prop_assert_eq!(ended.len(), h.jobs.len());
        prop_assert!(ended.values().all(|outcomes| outcomes.len() == 1));

        // The listener saw jobs start in submission order, each once.
        let starts: Vec<JobId> = log
            .lock()
            .unwrap()
            .iter()
            .filter_map(|e| match e {
                Event::Started { id, .. } => Some(*id),
                _ => None,
            })
            .collect();
        prop_assert!(starts.windows(2).all(|w| w[0] < w[1]));
    }
}
