//! The run scheduler: admission, FIFO order, core assignment, cancellation and settings changes,
//! with a state-machine property test over the real (threaded) scheduler.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use morecode_core::resources::{Limits, LimitsError, Machine};
use morecode_core::scheduler::{
    CancelReason, Event, JobHandle, JobId, JobStatus, Listener, Outcome, Scheduler, SubmitError,
};
use proptest::prelude::*;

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

/// A job that runs until told to finish (a send on the returned sender) or until cancelled.
struct Controlled {
    handle: JobHandle,
    finish: Sender<()>,
    memory_mb: u64,
}

fn submit(scheduler: &Scheduler, memory_mb: u64) -> Result<Controlled, SubmitError> {
    let (finish, finished) = mpsc::channel::<()>();
    let on_cancel = finish.clone();
    let handle = scheduler.submit(memory_mb, move |ctx| {
        let on_cancel = on_cancel.clone();
        ctx.cancel_token().on_cancel(move || {
            let _ = on_cancel.send(());
        });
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
    assert!(running.cancel_token().is_cancelled());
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
fn a_panicking_job_frees_its_slots() {
    let scheduler = Scheduler::new(machine(), limits(1, 1024)).unwrap();
    let panicking = scheduler
        .submit(100, |_| panic!("the job panicked on purpose"))
        .unwrap();
    assert_eq!(panicking.wait_timeout(LONG), Some(Outcome::Finished));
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

#[derive(Debug, Clone)]
enum Op {
    Submit(u64),
    /// Cancel the job at this index of all jobs submitted so far (modulo their number).
    Cancel(usize),
    /// Finish the running job at this index (modulo their number).
    Finish(usize),
    SetLimits(u32, u64),
}

fn op() -> impl Strategy<Value = Op> {
    prop_oneof![
        4 => (0u64..=5000).prop_map(Op::Submit),
        2 => any::<usize>().prop_map(Op::Cancel),
        3 => any::<usize>().prop_map(Op::Finish),
        1 => (1u32..=8, 256u64..=4096).prop_map(|(w, b)| Op::SetLimits(w, b)),
    ]
}

/// What the test expects a job to end as.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Expect {
    Live,
    Ended(Outcome),
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 128, ..ProptestConfig::default() })]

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
        let mut jobs: Vec<Controlled> = Vec::new();
        let mut expect: Vec<Expect> = Vec::new();
        let mut started: BTreeSet<JobId> = BTreeSet::new();
        let mut index_of: BTreeMap<JobId, usize> = BTreeMap::new();

        for op in ops {
            let limits_now = scheduler.limits();
            match op {
                Op::Submit(memory_mb) => match submit(&scheduler, memory_mb) {
                    Ok(job) => {
                        prop_assert!(memory_mb <= limits_now.memory_budget_mb);
                        index_of.insert(job.handle.id(), jobs.len());
                        jobs.push(job);
                        expect.push(Expect::Live);
                    }
                    Err(SubmitError::TooBig { memory_mb: m, budget_mb }) => {
                        prop_assert_eq!(m, memory_mb);
                        prop_assert_eq!(budget_mb, limits_now.memory_budget_mb);
                        prop_assert!(memory_mb > budget_mb);
                    }
                    Err(other) => prop_assert!(false, "unexpected {other}"),
                },
                Op::Cancel(i) if !jobs.is_empty() => {
                    let i = i % jobs.len();
                    let live = jobs[i].handle.outcome().is_none();
                    prop_assert_eq!(jobs[i].handle.cancel(), live);
                    if live {
                        let outcome = jobs[i].handle.wait_timeout(LONG);
                        prop_assert_eq!(outcome, Some(Outcome::Cancelled(CancelReason::Requested)));
                        expect[i] = Expect::Ended(Outcome::Cancelled(CancelReason::Requested));
                    }
                }
                Op::Finish(i) => {
                    let running = scheduler.snapshot().running;
                    if !running.is_empty() {
                        let id = running[i % running.len()].id;
                        let j = index_of[&id];
                        prop_assert_eq!(finish(&jobs[j]), Outcome::Finished);
                        expect[j] = Expect::Ended(Outcome::Finished);
                    }
                }
                Op::SetLimits(workers, budget) => {
                    let queued_before = scheduler.snapshot().queued;
                    scheduler.set_limits(limits(workers, budget)).unwrap();
                    for id in queued_before {
                        let j = index_of[&id];
                        if jobs[j].memory_mb > budget {
                            let outcome = Outcome::Cancelled(CancelReason::TooBig {
                                memory_mb: jobs[j].memory_mb,
                                budget_mb: budget,
                            });
                            prop_assert_eq!(jobs[j].handle.outcome(), Some(outcome));
                            expect[j] = Expect::Ended(outcome);
                        }
                    }
                }
                Op::Cancel(_) => {}
            }

            // The invariants, after every step.
            let snapshot = scheduler.snapshot();
            let limits = snapshot.limits;
            let mut cores = BTreeSet::new();
            for job in &snapshot.running {
                let memory_mb = jobs[index_of[&job.id]].memory_mb;
                prop_assert_eq!(job.cores.len() as u64, job.limits.slots_for(memory_mb));
                prop_assert!(job.reserved_mb >= memory_mb);
                for core in &job.cores {
                    prop_assert!(machine.cpus().contains(core));
                    prop_assert!(cores.insert(*core), "core {} is held twice", core);
                }
            }
            let new: Vec<JobId> = snapshot
                .running
                .iter()
                .map(|r| r.id)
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
                let memory_mb = jobs[index_of[head]].memory_mb;
                let slots = limits.slots_for(memory_mb);
                prop_assert!(
                    snapshot.used_workers + slots > u64::from(limits.workers)
                        || snapshot.reserved_mb + limits.memory_of_slots(slots)
                            > limits.memory_budget_mb,
                    "the head could start but waits"
                );
            }
        }

        // Every job ends finished or cancelled, as the steps said.
        for (job, expected) in jobs.iter().zip(&expect) {
            if *expected == Expect::Live {
                job.handle.cancel();
            }
        }
        for (job, expected) in jobs.iter().zip(&expect) {
            let outcome = job.handle.wait_timeout(LONG);
            match expected {
                Expect::Ended(outcome_expected) => prop_assert_eq!(outcome, Some(*outcome_expected)),
                Expect::Live => prop_assert_eq!(
                    outcome,
                    Some(Outcome::Cancelled(CancelReason::Requested))
                ),
            }
        }
        let snapshot = scheduler.snapshot();
        prop_assert!(snapshot.queued.is_empty() && snapshot.running.is_empty());
        prop_assert_eq!((snapshot.used_workers, snapshot.reserved_mb), (0, 0));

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
