//! The run scheduler: a FIFO queue in front of `workers` worker slots and a memory budget (D8).
//!
//! A job needing `memory_mb` takes `ceil(memory_mb / (memory_budget_mb / workers))` slots (at
//! least 1, see [`Limits::slots_for`]) and starts only when that many slots, and the memory they
//! bring, are free. Jobs start in the order they were submitted: only the head of the queue may
//! start, so a big job is never starved by small ones behind it.
//!
//! A job may ask to run alone ([`Scheduler::submit_alone`]): it starts once nothing else runs, and
//! nothing starts beside it. So does one that needs more than the whole budget, so every problem
//! the machine has the memory for can run. One needing more than [`Machine::max_memory_mb`] is
//! refused at submit ([`SubmitError::TooBig`]).
//!
//! Each running job is assigned distinct CPU ids, one per slot ([`RunContext::cores`]); the
//! scheduler pins nothing itself, the runner applies the assignment through the sandbox.
//!
//! # Threads, and use from async code
//!
//! The scheduler knows nothing of what a job does: a job is a closure, run on a thread of its
//! own (runs wait on child processes, which blocks). Every job ends exactly once, with an
//! [`Outcome`]: finished, cancelled, or failed (its closure panicked or never got a thread). Its state is behind one `std` mutex, held
//! only for short bookkeeping and never across a job, so every method but [`JobHandle::wait`]
//! and [`JobHandle::wait_timeout`] returns at once and may be called from async code. To learn
//! of changes without blocking, pass a [`Listener`]: it gets every [`Event`], in order. A job
//! delivers its own results (e.g. through a channel it captured).

mod cancel;
mod queue;

use std::collections::HashMap;
use std::fmt;
use std::num::ParseIntError;
use std::panic::{self, AssertUnwindSafe};
use std::str::FromStr;
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::thread;
use std::time::Duration;

pub use cancel::CancelToken;
use queue::{Queue, Reservation};

use crate::resources::{Limits, Machine};

/// The number the scheduler gives a job, unique for the scheduler's life and growing from 1.
/// It travels as a plain number (`/api/runs/{id}`): `JobId::from(7)`, `"7".parse()`,
/// [`JobId::get`] and `Display` convert both ways. A number the scheduler never gave is simply
/// not found ([`Scheduler::cancel`] returns false, [`Scheduler::status`] `None`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct JobId(u64);

impl JobId {
    /// The number.
    pub fn get(self) -> u64 {
        self.0
    }
}

impl From<u64> for JobId {
    fn from(id: u64) -> Self {
        Self(id)
    }
}

impl From<JobId> for u64 {
    fn from(id: JobId) -> Self {
        id.0
    }
}

impl FromStr for JobId {
    type Err = ParseIntError;

    /// A decimal number, as [`fmt::Display`] writes it.
    fn from_str(text: &str) -> Result<Self, Self::Err> {
        text.parse().map(Self)
    }
}

impl fmt::Display for JobId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// Why a job was not queued.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SubmitError {
    /// The job needs more memory than runs may be given on this machine
    /// ([`Machine::max_memory_mb`]), so it could never start.
    #[error(
        "this run needs {memory_mb} MB of memory, and this machine can only give it {max_mb} MB"
    )]
    TooBig { memory_mb: u64, max_mb: u64 },

    /// [`Scheduler::shutdown`] was called.
    #[error("the scheduler is shutting down")]
    ShutDown,
}

/// Why a job was cancelled.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CancelReason {
    /// [`Scheduler::cancel`] or [`JobHandle::cancel`].
    Requested,
    /// [`Scheduler::shutdown`].
    ShutDown,
}

/// Why a job failed: its closure did not run to the end, for a reason that is not the job's
/// result (a bug, or a machine out of threads). The runner reports it as an internal error.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Failure {
    /// The closure panicked. The panic message was printed by the panic hook.
    Panicked,
    /// No thread could be started for it (the process is out of threads or memory): the
    /// closure never ran, and was dropped.
    NoThread,
}

/// How a job ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Outcome {
    /// Its closure returned without being cancelled.
    Finished,
    /// It was cancelled: removed from the queue, or asked to stop while running and returned.
    Cancelled(CancelReason),
    /// Its closure panicked or never got a thread, whether or not it was being cancelled.
    Failed(Failure),
}

/// Where a job is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum JobStatus {
    /// Waiting; `position` 0 is the next to start.
    Queued { position: usize },
    /// Running on `cores` (one per slot), holding `reserved_mb` of the budget. `cancelling`
    /// once it has been asked to stop.
    Running {
        cores: Vec<usize>,
        reserved_mb: u64,
        cancelling: bool,
    },
    /// Done.
    Ended(Outcome),
}

/// A change the [`Listener`] is told of.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Event {
    /// A job was queued, or moved up the queue.
    Queued { id: JobId, position: usize },
    /// A job started on `cores`.
    Started {
        id: JobId,
        cores: Vec<usize>,
        reserved_mb: u64,
    },
    /// A job ended.
    Ended { id: JobId, outcome: Outcome },
}

/// Called with every [`Event`], in order, while the scheduler's lock is held: it must return
/// quickly (a non-blocking channel send) and must not call the scheduler. A job's `Ended` event
/// is delivered before [`JobHandle::wait`] returns, and every job gets exactly one. A panic in
/// the listener is caught and printed; the scheduler carries on as if it had returned.
pub type Listener = Arc<dyn Fn(&Event) + Send + Sync>;

/// What a running job is given.
#[derive(Debug, Clone)]
pub struct RunContext {
    id: JobId,
    cores: Vec<usize>,
    memory_mb: u64,
    reserved_mb: u64,
    cancel: CancelToken,
}

impl RunContext {
    /// The job.
    pub fn id(&self) -> JobId {
        self.id
    }

    /// The CPU ids this job may pin its process to, one per slot it holds; no other running job
    /// holds them.
    pub fn cores(&self) -> &[usize] {
        &self.cores
    }

    /// The memory the job said it needs, in MB.
    pub fn memory_mb(&self) -> u64 {
        self.memory_mb
    }

    /// The memory its slots hold, in MB: at least [`Self::memory_mb`].
    pub fn reserved_mb(&self) -> u64 {
        self.reserved_mb
    }

    /// Cancelled when the job is to stop; see [`CancelToken`].
    pub fn cancel_token(&self) -> &CancelToken {
        &self.cancel
    }

    /// Whether the job has been asked to stop.
    pub fn is_cancelled(&self) -> bool {
        self.cancel.is_cancelled()
    }
}

/// How busy the scheduler is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Snapshot {
    /// The limits jobs start under.
    pub limits: Limits,
    /// Worker slots held by running jobs.
    pub used_workers: u64,
    /// Memory held by running jobs, in MB; above `limits.memory_budget_mb` only while a job that
    /// needs more runs alone.
    pub reserved_mb: u64,
    /// Waiting jobs, the next to start first.
    pub queued: Vec<JobId>,
    /// Running jobs, by id.
    pub running: Vec<RunningJob>,
}

/// A running job in a [`Snapshot`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunningJob {
    pub id: JobId,
    pub cores: Vec<usize>,
    pub reserved_mb: u64,
}

type Work = Box<dyn FnOnce(&RunContext) + Send>;

/// The scheduler. Cloning it gives another handle to the same queue.
#[derive(Clone)]
pub struct Scheduler {
    inner: Arc<Inner>,
}

struct Inner {
    machine: Machine,
    listener: Option<Listener>,
    state: Mutex<State>,
    /// Tests: make every thread spawn fail.
    #[cfg(test)]
    fail_spawns: std::sync::atomic::AtomicBool,
}

struct State {
    queue: Queue<Work>,
    next_id: u64,
    cells: HashMap<JobId, Arc<Cell>>,
    cancelling: HashMap<JobId, CancelReason>,
    shut_down: bool,
}

/// What a job's handles share: its cancel token and, once it ends, its outcome.
struct Cell {
    memory_mb: u64,
    cancel: CancelToken,
    outcome: Mutex<Option<Outcome>>,
    ended: Condvar,
}

impl Cell {
    fn outcome(&self) -> MutexGuard<'_, Option<Outcome>> {
        self.outcome.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// What to do once the lock is released.
#[derive(Default)]
struct Effects {
    spawn: Vec<(RunContext, Work)>,
    cancel: Vec<CancelToken>,
    drop: Vec<Work>,
}

impl Scheduler {
    /// A scheduler for `machine`, starting jobs under `limits`, brought within the machine
    /// ([`Machine::clamp`]).
    pub fn new(machine: Machine, limits: Limits) -> Self {
        Self::build(machine, limits, None)
    }

    /// [`Self::new`], telling `listener` of every [`Event`].
    pub fn with_listener(machine: Machine, limits: Limits, listener: Listener) -> Self {
        Self::build(machine, limits, Some(listener))
    }

    fn build(machine: Machine, limits: Limits, listener: Option<Listener>) -> Self {
        let limits = machine.clamp(limits);
        Self {
            inner: Arc::new(Inner {
                state: Mutex::new(State {
                    queue: Queue::new(&machine, limits),
                    next_id: 1,
                    cells: HashMap::new(),
                    cancelling: HashMap::new(),
                    shut_down: false,
                }),
                machine,
                listener,
                #[cfg(test)]
                fail_spawns: std::sync::atomic::AtomicBool::new(false),
            }),
        }
    }

    /// The machine jobs run on.
    pub fn machine(&self) -> &Machine {
        &self.inner.machine
    }

    /// The limits jobs start under.
    pub fn limits(&self) -> Limits {
        self.inner.lock().queue.limits()
    }

    /// Queue `work`, a run needing `memory_mb`. It runs on a thread of its own once its slots
    /// are free; its slots are freed when it returns.
    pub fn submit(
        &self,
        memory_mb: u64,
        work: impl FnOnce(&RunContext) + Send + 'static,
    ) -> Result<JobHandle, SubmitError> {
        self.queue(memory_mb, false, Box::new(work))
    }

    /// [`Self::submit`], for work that is to run alone: it starts once nothing else runs, and
    /// nothing starts beside it.
    pub fn submit_alone(
        &self,
        memory_mb: u64,
        work: impl FnOnce(&RunContext) + Send + 'static,
    ) -> Result<JobHandle, SubmitError> {
        self.queue(memory_mb, true, Box::new(work))
    }

    fn queue(&self, memory_mb: u64, alone: bool, work: Work) -> Result<JobHandle, SubmitError> {
        let mut effects = Effects::default();
        let handle = {
            let mut state = self.inner.lock();
            if state.shut_down {
                return Err(SubmitError::ShutDown);
            }
            state.queue.check(memory_mb)?;
            let id = JobId(state.next_id);
            state.next_id += 1;
            let cell = Arc::new(Cell {
                memory_mb,
                cancel: CancelToken::new(),
                outcome: Mutex::new(None),
                ended: Condvar::new(),
            });
            state.cells.insert(id, cell.clone());
            state.queue.push(id, memory_mb, alone, work);
            let position = state.queue.waiting_len() - 1;
            self.inner.emit(&Event::Queued { id, position });
            self.inner.start_ready(&mut state, &mut effects);
            JobHandle {
                id,
                cell,
                inner: self.inner.clone(),
            }
        };
        self.inner.apply(effects);
        Ok(handle)
    }

    /// Cancel a job: a waiting one is removed from the queue and ends at once; a running one is
    /// asked to stop through its [`CancelToken`] and ends when its closure returns. Returns
    /// false if the job has already ended (or never existed).
    pub fn cancel(&self, id: JobId) -> bool {
        self.inner.cancel(id, CancelReason::Requested)
    }

    /// Where the job is, while it waits or runs; `None` once it has ended (its handles still
    /// know how).
    pub fn status(&self, id: JobId) -> Option<JobStatus> {
        let state = self.inner.lock();
        state.live_status(id)
    }

    /// A handle to a job that has not ended.
    pub fn handle(&self, id: JobId) -> Option<JobHandle> {
        let state = self.inner.lock();
        state.cells.get(&id).map(|cell| JobHandle {
            id,
            cell: cell.clone(),
            inner: self.inner.clone(),
        })
    }

    /// Refuse new jobs, cancel every waiting one and ask every running one to stop. Does not
    /// wait for them.
    pub fn shutdown(&self) {
        let mut effects = Effects::default();
        {
            let mut state = self.inner.lock();
            state.shut_down = true;
            for (id, work) in state.queue.drain_waiting() {
                self.inner
                    .end(&mut state, id, Outcome::Cancelled(CancelReason::ShutDown));
                effects.drop.push(work);
            }
            let running: Vec<JobId> = state.queue.running().map(|(id, _)| id).collect();
            for id in running {
                state.cancelling.entry(id).or_insert(CancelReason::ShutDown);
                effects.cancel.push(state.cells[&id].cancel.clone());
            }
        }
        self.inner.apply(effects);
    }

    /// How busy the scheduler is now.
    pub fn snapshot(&self) -> Snapshot {
        let state = self.inner.lock();
        Snapshot {
            limits: state.queue.limits(),
            used_workers: state.queue.used_slots(),
            reserved_mb: state.queue.reserved_mb(),
            queued: state.queue.waiting_ids(),
            running: state
                .queue
                .running()
                .map(|(id, r)| RunningJob {
                    id,
                    cores: r.cores.clone(),
                    reserved_mb: r.reserved_mb,
                })
                .collect(),
        }
    }
}

impl fmt::Debug for Scheduler {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Scheduler")
            .field("machine", &self.inner.machine)
            .field("snapshot", &self.snapshot())
            .finish()
    }
}

impl State {
    fn live_status(&self, id: JobId) -> Option<JobStatus> {
        if let Some(position) = self.queue.position(id) {
            return Some(JobStatus::Queued { position });
        }
        let reservation = self.queue.reservation(id)?;
        Some(JobStatus::Running {
            cores: reservation.cores.clone(),
            reserved_mb: reservation.reserved_mb,
            cancelling: self.cancelling.contains_key(&id),
        })
    }
}

impl Inner {
    fn lock(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Tell the listener. A panicking listener must not leave the state half updated (a job
    /// holding its slots forever, a waiter never woken), so the panic stops here.
    fn emit(&self, event: &Event) {
        if let Some(listener) = &self.listener
            && panic::catch_unwind(AssertUnwindSafe(|| listener(event))).is_err()
        {
            eprintln!("morecode: the scheduler's listener panicked on {event:?}");
        }
    }

    /// Tell the listener of every waiting job whose position changed since `before`.
    fn emit_moves(&self, state: &State, before: &[JobId]) {
        if self.listener.is_none() {
            return;
        }
        for (position, id) in state.queue.waiting_ids().into_iter().enumerate() {
            if before.iter().position(|b| *b == id) != Some(position) {
                self.emit(&Event::Queued { id, position });
            }
        }
    }

    /// Record how a job ended and wake its waiters. The listener hears of it first, so a waiter
    /// that wakes knows the listener has.
    fn end(&self, state: &mut State, id: JobId, outcome: Outcome) {
        state.cancelling.remove(&id);
        self.emit(&Event::Ended { id, outcome });
        if let Some(cell) = state.cells.remove(&id) {
            *cell.outcome() = Some(outcome);
            cell.ended.notify_all();
        }
    }

    /// Start every job at the front that fits.
    fn start_ready(&self, state: &mut State, effects: &mut Effects) {
        let before = if self.listener.is_some() {
            state.queue.waiting_ids()
        } else {
            Vec::new()
        };
        let started = state.queue.start_ready();
        for (
            id,
            Reservation {
                cores, reserved_mb, ..
            },
            work,
        ) in started
        {
            let cell = &state.cells[&id];
            self.emit(&Event::Started {
                id,
                cores: cores.clone(),
                reserved_mb,
            });
            let context = RunContext {
                id,
                cores,
                memory_mb: cell.memory_mb,
                reserved_mb,
                cancel: cell.cancel.clone(),
            };
            effects.spawn.push((context, work));
        }
        self.emit_moves(state, &before);
    }

    fn cancel(self: &Arc<Self>, id: JobId, reason: CancelReason) -> bool {
        let mut effects = Effects::default();
        let found = {
            let mut state = self.lock();
            let before = state.queue.waiting_ids();
            if let Some(work) = state.queue.remove_waiting(id) {
                self.end(&mut state, id, Outcome::Cancelled(reason));
                effects.drop.push(work);
                self.emit_moves(&state, &before);
                // The head may have been what blocked the jobs behind it.
                self.start_ready(&mut state, &mut effects);
                true
            } else if state.queue.reservation(id).is_some() {
                state.cancelling.entry(id).or_insert(reason);
                effects.cancel.push(state.cells[&id].cancel.clone());
                true
            } else {
                false
            }
        };
        self.apply(effects);
        found
    }

    /// A running job's closure returned (`failure` says if it did not run to the end) and its
    /// cancel token is closed: free its slots and start what now fits. Returns what to apply.
    fn finish(&self, id: JobId, failure: Option<Failure>) -> Effects {
        let mut effects = Effects::default();
        let mut state = self.lock();
        if state.queue.release(id).is_none() {
            return effects;
        }
        let outcome = match (failure, state.cancelling.get(&id)) {
            (Some(failure), _) => Outcome::Failed(failure),
            (None, Some(reason)) => Outcome::Cancelled(*reason),
            (None, None) => Outcome::Finished,
        };
        self.end(&mut state, id, outcome);
        self.start_ready(&mut state, &mut effects);
        effects
    }

    /// Outside the lock: cancel tokens, drop discarded closures, spawn started jobs. A job whose
    /// thread cannot be spawned ends at once, which may start the next: those are applied in a
    /// loop, not by recursion, so a long queue on a machine out of threads cannot overflow the
    /// stack.
    fn apply(self: &Arc<Self>, mut effects: Effects) {
        loop {
            for token in effects.cancel.drain(..) {
                token.cancel();
            }
            effects.drop.clear();
            let spawn = std::mem::take(&mut effects.spawn);
            if spawn.is_empty() {
                return;
            }
            for (context, work) in spawn {
                let id = context.id;
                let token = context.cancel.clone();
                if self.spawn(context, work).is_err() {
                    // The closure (and the context) went with the failed spawn: the job never
                    // ran. Free its slots.
                    token.close();
                    let more = self.finish(id, Some(Failure::NoThread));
                    effects.cancel.extend(more.cancel);
                    effects.drop.extend(more.drop);
                    effects.spawn.extend(more.spawn);
                }
            }
        }
    }

    /// Run `work` on a thread of its own; when it returns (or panics), close its cancel token,
    /// then free its slots.
    fn spawn(self: &Arc<Self>, context: RunContext, work: Work) -> std::io::Result<()> {
        #[cfg(test)]
        if self.fail_spawns.load(std::sync::atomic::Ordering::SeqCst) {
            drop((context, work));
            return Err(std::io::Error::other("spawn failure injected by a test"));
        }
        let id = context.id;
        let inner = self.clone();
        thread::Builder::new()
            .name(format!("morecode-run-{id}"))
            .spawn(move || {
                let result = panic::catch_unwind(AssertUnwindSafe(|| work(&context)));
                // The panic hook has printed a panic's message; the outcome reports it.
                let failure = result.is_err().then_some(Failure::Panicked);
                context.cancel.close();
                drop(context);
                let effects = inner.finish(id, failure);
                inner.apply(effects);
            })
            .map(drop)
    }
}

/// A job: where it is, its cores, how to cancel it and how it ended.
#[derive(Clone)]
pub struct JobHandle {
    id: JobId,
    cell: Arc<Cell>,
    inner: Arc<Inner>,
}

impl JobHandle {
    /// The job.
    pub fn id(&self) -> JobId {
        self.id
    }

    /// Where the job is now.
    pub fn status(&self) -> JobStatus {
        let state = self.inner.lock();
        state
            .live_status(self.id)
            .or_else(|| self.outcome().map(JobStatus::Ended))
            .expect("a job is waiting, running or ended")
    }

    /// The CPU ids the job runs on, while it runs.
    pub fn cores(&self) -> Option<Vec<usize>> {
        match self.status() {
            JobStatus::Running { cores, .. } => Some(cores),
            _ => None,
        }
    }

    /// [`Scheduler::cancel`] this job.
    pub fn cancel(&self) -> bool {
        self.inner.cancel(self.id, CancelReason::Requested)
    }

    /// How the job ended, if it has.
    pub fn outcome(&self) -> Option<Outcome> {
        *self.cell.outcome()
    }

    /// Block until the job ends. Blocks the thread: from async code use the [`Listener`], or
    /// call this on a blocking thread.
    pub fn wait(&self) -> Outcome {
        let outcome = self.cell.outcome();
        let outcome = self
            .cell
            .ended
            .wait_while(outcome, |o| o.is_none())
            .unwrap_or_else(PoisonError::into_inner);
        outcome.expect("the wait ends once there is an outcome")
    }

    /// Block until the job ends or `timeout` passes.
    pub fn wait_timeout(&self, timeout: Duration) -> Option<Outcome> {
        let outcome = self.cell.outcome();
        let (outcome, _) = self
            .cell
            .ended
            .wait_timeout_while(outcome, timeout, |o| o.is_none())
            .unwrap_or_else(PoisonError::into_inner);
        *outcome
    }
}

impl fmt::Debug for JobHandle {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("JobHandle")
            .field("id", &self.id)
            .field("outcome", &self.outcome())
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;
    use std::sync::mpsc;

    use super::*;

    const LONG: Duration = Duration::from_secs(30);

    fn limits(workers: u32, memory_budget_mb: u64) -> Limits {
        Limits {
            workers,
            memory_budget_mb,
        }
    }

    #[test]
    fn a_job_without_a_thread_fails_and_frees_its_slots() {
        let scheduler = Scheduler::new(Machine::new(0..2, 16 * 1024), limits(1, 1024));
        scheduler.inner.fail_spawns.store(true, Ordering::SeqCst);
        let ran = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let r = ran.clone();
        let job = scheduler
            .submit(100, move |_| r.store(true, Ordering::SeqCst))
            .unwrap();
        assert_eq!(job.outcome(), Some(Outcome::Failed(Failure::NoThread)));
        assert!(!ran.load(Ordering::SeqCst), "the closure never ran");
        let snapshot = scheduler.snapshot();
        assert_eq!((snapshot.used_workers, snapshot.reserved_mb), (0, 0));

        scheduler.inner.fail_spawns.store(false, Ordering::SeqCst);
        let next = scheduler.submit(100, |_| {}).unwrap();
        assert_eq!(next.wait_timeout(LONG), Some(Outcome::Finished));
    }

    /// With no threads to be had, a long queue fails job after job in one call. That must be a
    /// loop: by recursion (`apply → finish → apply`) it would overflow this small stack.
    #[test]
    fn a_long_queue_without_threads_fails_without_recursing() {
        const JOBS: usize = 20_000;
        let scheduler = Scheduler::new(Machine::new(0..2, 16 * 1024), limits(2, 2048));
        let (release, released) = mpsc::channel::<()>();
        let blocker = scheduler
            .submit(100, move |_| {
                let _ = released.recv();
            })
            .unwrap();
        // Waits for the blocker, and holds the queue back.
        let head = scheduler.submit_alone(100, |_| {}).unwrap();
        let queued: Vec<JobHandle> = (0..JOBS)
            .map(|_| scheduler.submit(100, |_| {}).unwrap())
            .collect();
        scheduler.inner.fail_spawns.store(true, Ordering::SeqCst);

        // Cancelling the head starts the next, whose spawn fails, which starts the next, …
        thread::Builder::new()
            .stack_size(128 * 1024)
            .spawn(move || assert!(head.cancel()))
            .unwrap()
            .join()
            .expect("no stack overflow");
        for job in &queued {
            assert_eq!(job.outcome(), Some(Outcome::Failed(Failure::NoThread)));
        }
        assert_eq!(scheduler.snapshot().running.len(), 1);

        scheduler.inner.fail_spawns.store(false, Ordering::SeqCst);
        release.send(()).unwrap();
        assert_eq!(blocker.wait_timeout(LONG), Some(Outcome::Finished));
    }
}
