//! The runs the server knows: each one's events, kept so a client that connects late, or again,
//! reads them from the start.
//!
//! A run is a scheduler job. Its closure ([`Work::execute`]) gives the judge the request, sends
//! each event on as it comes, records the result and sends `finished` last. A run that never
//! reaches its closure, or does not come back from it, gets its `finished` from the scheduler's
//! listener instead, so every stream ends with exactly one.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, mpsc};
use std::thread;

use morecode_core::progress;
use morecode_core::scheduler::{
    CancelReason, Event as Scheduled, JobId, Listener, Outcome, RunContext, Scheduler, SubmitError,
};
use morecode_core::store::{CaseResult, Mode as Recorded, NewSubmission};
use morecode_judge::Judge;
use morecode_judge::calibration::time_limits;
use morecode_judge::pack::Problem;
use morecode_judge::pipeline::{
    CancelFn, Control, Event, Mode, Request, Summary, TestCase, Verdict as Judged,
};
use serde_json::Value as Json;
use tokio::sync::watch;

use crate::calibration;
use crate::events::{CaseEvent, FinishedEvent, RunEvent, Verdict};
use crate::state::Stores;

/// Finished runs kept for late readers: at most this many, and while their events fit in
/// [`KEPT_BYTES`], but never fewer than [`ALWAYS_KEPT`].
const KEPT_RUNS: usize = 64;
const KEPT_BYTES: usize = 64 << 20;
const ALWAYS_KEPT: usize = 8;

/// One event as the stream sends it.
#[derive(Debug, Clone)]
pub(crate) struct Sent {
    pub name: &'static str,
    pub data: Arc<str>,
}

#[derive(Default)]
struct Log {
    events: Vec<Sent>,
    started: bool,
    finished: bool,
    bytes: usize,
}

/// One run's events so far.
pub(crate) struct Run {
    total: usize,
    log: Mutex<Log>,
    /// The number of events, so readers can wait for more.
    grown: watch::Sender<usize>,
}

impl Run {
    fn new(total: usize) -> Self {
        Self {
            total,
            log: Mutex::new(Log::default()),
            grown: watch::Sender::new(0),
        }
    }

    fn log(&self) -> MutexGuard<'_, Log> {
        self.log.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Adds `event`, unless the run has already finished.
    fn push(&self, log: &mut Log, event: &RunEvent) {
        if log.finished {
            return;
        }
        let data = serde_json::to_string(event).expect("an event is plain JSON");
        log.finished = matches!(event, RunEvent::Finished(_));
        log.bytes += data.len();
        log.events.push(Sent {
            name: event.name(),
            data: data.into(),
        });
        self.grown.send_replace(log.events.len());
    }

    fn send(&self, event: &RunEvent) {
        self.push(&mut self.log(), event);
    }

    /// The scheduler says where the run waits; stale once it has begun.
    fn queued(&self, position: usize) {
        let mut log = self.log();
        if !log.started {
            self.push(&mut log, &RunEvent::Queued { position });
        }
    }

    fn begin(&self) {
        self.log().started = true;
    }

    /// The scheduler says the job is over. Normally the closure has sent `finished` already.
    fn ended(&self, outcome: Outcome) {
        let (verdict, why) = match outcome {
            Outcome::Cancelled(CancelReason::Requested) => {
                (Verdict::Cancelled, "the run was cancelled".to_owned())
            }
            Outcome::Cancelled(CancelReason::ShutDown) => {
                (Verdict::Cancelled, "the server is shutting down".to_owned())
            }
            Outcome::Cancelled(CancelReason::TooBig {
                memory_mb,
                budget_mb,
            }) => (
                Verdict::Cancelled,
                SubmitError::TooBig {
                    memory_mb,
                    budget_mb,
                }
                .to_string(),
            ),
            Outcome::Finished | Outcome::Failed(_) => (
                Verdict::InternalError,
                "MoreCode could not run this; its log says why".to_owned(),
            ),
        };
        let finished = FinishedEvent::without_judging(verdict, self.total, why);
        self.send(&RunEvent::Finished(finished));
    }

    /// The event at `index` once there is one; `None` when the run ended before it.
    pub(crate) async fn event(
        &self,
        index: usize,
        grown: &mut watch::Receiver<usize>,
    ) -> Option<Sent> {
        loop {
            {
                let log = self.log();
                if let Some(sent) = log.events.get(index) {
                    return Some(sent.clone());
                }
                if log.finished {
                    return None;
                }
            }
            grown.changed().await.ok()?;
        }
    }

    pub(crate) fn watch(&self) -> watch::Receiver<usize> {
        self.grown.subscribe()
    }
}

/// Every run still known, by its job's id.
#[derive(Default)]
pub(crate) struct Runs {
    known: Mutex<BTreeMap<JobId, Arc<Run>>>,
}

impl Runs {
    /// The registry, and the listener that tells it what the scheduler does.
    ///
    /// The listener runs under the scheduler's lock and [`Runs::submit`] calls the scheduler
    /// under the registry's, so the listener only passes events on to a thread of its own.
    pub(crate) fn new() -> (Arc<Self>, Listener) {
        let runs = Arc::new(Self::default());
        let (events, heard) = mpsc::channel::<Scheduled>();
        let registry = Arc::clone(&runs);
        // Ends when the scheduler, and with it the listener, is dropped.
        thread::Builder::new()
            .name("morecode-run-events".to_owned())
            .spawn(move || {
                for event in heard {
                    match event {
                        Scheduled::Queued { id, position } => {
                            if let Some(run) = registry.get(id) {
                                run.queued(position);
                            }
                        }
                        Scheduled::Ended { id, outcome } => {
                            if let Some(run) = registry.get(id) {
                                run.ended(outcome);
                            }
                        }
                        Scheduled::Started { .. } => {}
                    }
                }
            })
            .expect("the server can start a thread");
        let listener: Listener = Arc::new(move |event: &Scheduled| {
            // Only fails once the thread has gone, with the server.
            let _ = events.send(event.clone());
        });
        (runs, listener)
    }

    fn known(&self) -> MutexGuard<'_, BTreeMap<JobId, Arc<Run>>> {
        self.known.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn get(&self, id: JobId) -> Option<Arc<Run>> {
        self.known().get(&id).cloned()
    }

    /// Queues `work` and keeps its run under the job's id.
    pub(crate) fn submit(
        &self,
        scheduler: &Scheduler,
        memory_mb: u64,
        work: Work,
    ) -> Result<JobId, SubmitError> {
        let run = Arc::new(Run::new(work.cases.len()));
        // Held across `submit`, so the listener's thread finds the run for the job's first event.
        let mut known = self.known();
        let sent = Arc::clone(&run);
        let job = scheduler.submit(memory_mb, move |context| work.execute(&sent, context))?;
        known.insert(job.id(), run);
        forget_old(&mut known);
        Ok(job.id())
    }
}

/// Drops the oldest finished runs past what is kept. A reader still following one keeps it.
fn forget_old(known: &mut BTreeMap<JobId, Arc<Run>>) {
    let finished: Vec<(JobId, usize)> = known
        .iter()
        .filter_map(|(id, run)| {
            let log = run.log();
            log.finished.then_some((*id, log.bytes))
        })
        .collect();
    let mut count = finished.len();
    let mut bytes: usize = finished.iter().map(|(_, bytes)| bytes).sum();
    for (id, size) in finished {
        if count <= ALWAYS_KEPT || (count <= KEPT_RUNS && bytes <= KEPT_BYTES) {
            break;
        }
        known.remove(&id);
        count -= 1;
        bytes -= size;
    }
}

/// A run to do.
pub(crate) struct Work {
    pub judge: Arc<Judge>,
    pub stores: Arc<Stores>,
    pub problem: Problem,
    pub code: String,
    pub mode: Mode,
    pub cases: Vec<TestCase>,
    /// Each case's name in the history (`pack:3`, `custom:7`), in the order of `cases`.
    pub names: Vec<String>,
    /// The workspace timer's elapsed seconds, from a Submit; the store keeps it only when the
    /// verdict is Accepted and the mode is Submit.
    pub elapsed_seconds: Option<u64>,
    /// Whether to pin the run to the cores the scheduler gives it.
    pub pin: bool,
}

impl Work {
    /// Judges, sends the events on, records the result and sends `finished`. Runs on the job's
    /// own thread, which the judge blocks until the run is over.
    fn execute(self, run: &Run, context: &RunContext) {
        run.begin();
        let token = context.cancel_token().clone();
        let cancel = CancelFn(move || token.is_cancelled());
        let control = Control {
            cancel: &cancel,
            cores: if self.pin { context.cores() } else { &[] },
        };
        // Times the reference first when there is no time for it; the limits follow from it.
        let calibration = calibration::for_run(
            &self.judge,
            &self.stores,
            &self.problem,
            context.reserved_mb(),
            &control,
        );
        let cases = self.cases.len();
        let limits = calibration.as_ref().map_or_else(
            || time_limits(&self.problem, None, cases),
            |calibration| calibration.limits(&self.problem, cases),
        );
        let request = Request {
            problem: &self.problem,
            code: &self.code,
            mode: self.mode,
            cases: &self.cases,
            limits,
        };
        let mut rows = Vec::new();
        let judged = self
            .judge
            .run(&request, &control, &mut |event| match event {
                Event::Started { total } => run.send(&RunEvent::Started { total }),
                Event::Case(report) => {
                    let name = self.names[report.index].clone();
                    rows.push(row(&report, name.clone()));
                    run.send(&RunEvent::Case(CaseEvent::new(report, name)));
                }
                // Sent below, once the result is recorded.
                Event::Finished(_) => {}
            });
        let finished = match judged {
            Ok(summary) => {
                let ratio = calibration
                    .as_ref()
                    .and_then(|calibration| calibration.ref_ratio(&request, &summary));
                self.record(summary, ratio, &rows)
            }
            // The request is checked before it is queued.
            Err(refused) => FinishedEvent::without_judging(
                Verdict::InternalError,
                self.cases.len(),
                refused.to_string(),
            ),
        };
        run.send(&RunEvent::Finished(finished));
    }

    /// Writes the result to the history, unless the run was cancelled.
    fn record(
        &self,
        summary: Summary,
        ref_ratio: Option<f64>,
        rows: &[CaseResult],
    ) -> FinishedEvent {
        if summary.verdict == Judged::Cancelled {
            return FinishedEvent::new(summary);
        }
        let new = NewSubmission {
            slug: self.problem.slug.clone(),
            language: progress::LANGUAGE.to_owned(),
            mode: match self.mode {
                Mode::Run => Recorded::Run,
                Mode::Submit => Recorded::Submit,
            },
            code: self.code.clone(),
            verdict: summary.verdict.as_str().to_owned(),
            passed: summary.passed,
            total: summary.total,
            runtime_ns: summary.runtime_ns,
            memory_kb: summary.memory_bytes.map(|bytes| bytes / 1024),
            ref_ratio,
            error: summary.error.clone(),
            elapsed_seconds: self.elapsed_seconds,
        };
        let recorded = self
            .stores
            .with(|store| progress::record_submission(store, &new, rows))
            .and_then(|recorded| recorded);
        let mut finished = FinishedEvent::new(summary);
        finished.ref_ratio = ref_ratio;
        match recorded {
            Ok(recorded) => finished.submission = Some(recorded.id),
            Err(error) => {
                eprintln!(
                    "morecode: a run of `{}` was not recorded: {error}",
                    new.slug
                );
                finished.record_error = Some(error.to_string());
            }
        }
        finished
    }
}

/// A judged case as the history keeps it: input and expected whole, so it can be kept as a case.
fn row(report: &morecode_judge::pipeline::CaseReport, name: String) -> CaseResult {
    let text = |value: &Json| value.to_string();
    CaseResult {
        name,
        verdict: report.verdict.as_str().to_owned(),
        time_ns: report.time_ns,
        memory_kb: None,
        input: Some(text(&Json::Array(report.input.clone()))),
        expected: report.expected.as_ref().map(text),
        output: report.output.as_ref().map(text),
        stderr: (!report.stderr.is_empty()).then(|| report.stderr.clone()),
        message: report.message.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn finish(run: &Run) {
        run.ended(Outcome::Finished);
    }

    #[test]
    fn nothing_follows_finished_and_a_stale_queue_position_is_dropped() {
        let run = Run::new(1);
        run.queued(1);
        run.begin();
        run.queued(0);
        run.send(&RunEvent::Started { total: 1 });
        finish(&run);
        finish(&run);
        run.send(&RunEvent::Started { total: 1 });
        let names: Vec<_> = run.log().events.iter().map(|sent| sent.name).collect();
        assert_eq!(names, ["queued", "started", "finished"]);
    }

    #[test]
    fn old_finished_runs_are_forgotten_and_live_ones_are_not() {
        let mut known = BTreeMap::new();
        let live = Arc::new(Run::new(1));
        known.insert(JobId::from(1), Arc::clone(&live));
        for id in 2..=(KEPT_RUNS as u64 + 10) {
            let run = Run::new(1);
            finish(&run);
            known.insert(JobId::from(id), Arc::new(run));
        }
        forget_old(&mut known);
        assert_eq!(known.len(), KEPT_RUNS + 1);
        assert!(known.contains_key(&JobId::from(1)), "still running");
        assert!(!known.contains_key(&JobId::from(2)), "the oldest finished");
        assert!(known.contains_key(&JobId::from(KEPT_RUNS as u64 + 10)));
    }
}
