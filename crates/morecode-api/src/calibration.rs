//! Calibration (D7) as the server does it: one scheduler job that reserves the whole memory
//! budget, so it runs alone, started at start-up when the stored one is missing, from another
//! machine or runtime, or made while the machine was busy, and on demand; and the reference time a
//! run takes its limits from.
//!
//! It measures the machine. A problem's reference is timed when a run first needs it
//! ([`for_run`]), unless a calibration is asked to time them all ([`References::All`]).
//!
//! Whoever asks while a calibration that does what they want is queued or running follows it. One
//! made while other work kept the machine busy does not replace one made on an idle machine.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, PoisonError};

use morecode_core::calibration;
use morecode_core::scheduler::RunContext;
use morecode_judge::Judge;
use morecode_judge::calibration::{
    self as measured, Calibration, CalibrationError, NotKept, Progress, Step,
};
use morecode_judge::pack::Problem;
use morecode_judge::pipeline::{CancelFn, Control};
use serde::{Deserialize, Serialize};
use tokio::sync::watch;
use utoipa::ToSchema;

use crate::error::ApiError;
use crate::state::{App, Stores};

/// Which reference solutions a calibration times, beside measuring the machine.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum References {
    /// None: each problem's is timed by the first run that needs it.
    #[default]
    OnFirstUse,
    /// Every problem's in the catalog, which takes minutes on a large one.
    All,
}

/// The calibration the machine has, as `GET /api/machine` answers it.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct MachineCalibration {
    /// 1 is the machine the limits were designed on, 2 one twice as fast.
    pub speed_factor: f64,
    /// When it was measured, in milliseconds since the Unix epoch.
    pub calibrated_at: i64,
    /// Whether it was measured on this runtime, processor and sandbox. One that was not is
    /// redone at the next start.
    pub current: bool,
    /// What other work did while it was measured; `null` where the machine could not say.
    #[schema(required = true)]
    pub other_work: Option<OtherWork>,
}

/// What other work did while a calibration measured.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, ToSchema)]
pub struct OtherWork {
    /// How many CPUs work other than the calibration's own runs kept busy, on average, while
    /// those runs ran.
    pub busy_cpus: f64,
    /// The CPUs MoreCode may use: those it may run on, or its cgroup's CPU quota where that is
    /// less (1.5 for `docker run --cpus=1.5`).
    pub cpus: f64,
    /// Whether that made the machine busy: other work kept more than 60% of what the
    /// calibration's own runs left of those CPUs busy. Such a calibration is likely slower than
    /// the machine, so its time limits are looser than they should be. It is measured again at
    /// the next start, and it never replaces one made on an idle machine.
    pub busy: bool,
}

impl From<measured::OtherWork> for OtherWork {
    fn from(other: measured::OtherWork) -> Self {
        Self {
            busy_cpus: other.busy_cpus,
            cpus: other.cpus,
            busy: other.busy(),
        }
    }
}

/// The stored calibration, `None` when the machine was never calibrated. A runtime that cannot
/// say what it is makes it not current. Only reads. Blocks.
pub(crate) fn stored(app: &App) -> Result<Option<MachineCalibration>, ApiError> {
    let Some((stored, calibrated_at)) = app.store(calibration::latest)? else {
        return Ok(None);
    };
    let current = app
        .judge
        .environment()
        .is_ok_and(|environment| stored.is_current(&environment));
    Ok(Some(MachineCalibration {
        speed_factor: stored.speed_factor,
        calibrated_at,
        current,
        other_work: stored.other_work.map(OtherWork::from),
    }))
}

/// How a calibration ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum CalibrationOutcome {
    /// Measured and kept. `other_work` says whether the machine was busy meanwhile: kept then
    /// only because there was no calibration made on an idle machine to keep instead.
    Calibrated,
    /// Measured while other work kept the machine busy, or beside noticeable other work and
    /// markedly slower than the calibration made earlier on an idle machine; not kept: that one
    /// stays. `error` says which.
    Busy,
    /// Stopped before it was done; nothing was kept.
    Cancelled,
    /// The benchmark, the runtime or the store failed; nothing was kept.
    Failed,
}

/// A problem whose reference solution could not be timed.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct UntimedProblem {
    pub slug: String,
    pub reason: String,
}

/// The end of a calibration: the last event of its stream.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CalibrationEnd {
    pub outcome: CalibrationOutcome,
    /// What it measured: 1 is the machine the limits were designed on, 2 one twice as fast.
    #[schema(required = true)]
    pub speed_factor: Option<f64>,
    /// How many problems have a new reference time.
    pub timed: usize,
    /// The problems that have none.
    pub failed: Vec<UntimedProblem>,
    /// What other work did while it measured; `null` when nothing was measured or the machine
    /// could not say.
    #[schema(required = true)]
    pub other_work: Option<OtherWork>,
    /// Why it was not calibrated.
    #[schema(required = true)]
    pub error: Option<String>,
}

impl CalibrationEnd {
    fn without_result(outcome: CalibrationOutcome, error: String) -> Self {
        Self {
            outcome,
            speed_factor: None,
            timed: 0,
            failed: Vec::new(),
            other_work: None,
            error: Some(error),
        }
    }
}

/// Where a calibration is. The SSE event's name is the value of `event`.
#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum CalibrationEvent {
    /// Waiting for the runs before it to end.
    Queued,
    /// Step `done + 1` of `total` has begun.
    Progress {
        done: usize,
        total: usize,
        /// The problem being timed; `null` for the benchmark of the machine.
        #[schema(required = true)]
        slug: Option<String>,
    },
    Finished(CalibrationEnd),
}

impl CalibrationEvent {
    pub(crate) fn name(&self) -> &'static str {
        match self {
            Self::Queued => "queued",
            Self::Progress { .. } => "progress",
            Self::Finished(_) => "finished",
        }
    }

    pub(crate) fn is_finished(&self) -> bool {
        matches!(self, Self::Finished(_))
    }
}

/// The calibration queued or running now, or the last one, and what it times.
#[derive(Default)]
pub(crate) struct Current(Mutex<Option<(References, watch::Receiver<CalibrationEvent>)>>);

/// The job's end of a calibration. Dropped without having finished, as when the job leaves the
/// queue without running or panics, it says so, so every reader sees an end.
struct Report(watch::Sender<CalibrationEvent>);

impl Report {
    fn send(&self, event: CalibrationEvent) {
        self.0.send_replace(event);
    }

    fn end(&self, end: CalibrationEnd) {
        self.send(CalibrationEvent::Finished(end));
    }
}

impl Drop for Report {
    fn drop(&mut self) {
        if self.0.borrow().is_finished() {
            return;
        }
        let (outcome, why) = if std::thread::panicking() {
            (
                CalibrationOutcome::Failed,
                "MoreCode could not calibrate; its log says why",
            )
        } else {
            (
                CalibrationOutcome::Cancelled,
                "the calibration was cancelled before it ran",
            )
        };
        self.end(CalibrationEnd::without_result(outcome, why.to_owned()));
    }
}

/// Queues a calibration, unless one that times at least `references` is queued or running
/// already; either way, returns where to follow it. Blocks.
pub(crate) fn start(
    app: &App,
    references: References,
) -> Result<watch::Receiver<CalibrationEvent>, ApiError> {
    let mut current = app
        .calibration
        .0
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    if let Some((timing, running)) = current.as_ref()
        && !running.borrow().is_finished()
        && *timing >= references
    {
        return Ok(running.clone());
    }
    let (problems, unloadable) = match references {
        References::OnFirstUse => Default::default(),
        References::All => problems(app),
    };
    let (sender, events) = watch::channel(CalibrationEvent::Queued);
    let report = Report(sender);
    let judge = Arc::clone(&app.judge);
    let stores = Arc::clone(&app.stores);
    let pin = app.scheduler.machine().pins_runs();
    // The whole budget takes every worker: nothing runs beside it.
    let budget = app.scheduler.limits().memory_budget_mb;
    app.scheduler.submit(budget, move |context| {
        let end = measure(
            &judge, &stores, &problems, unloadable, pin, context, &report,
        );
        log(&end);
        report.end(end);
    })?;
    *current = Some((references, events.clone()));
    Ok(events)
}

/// Queues a calibration when the stored one is missing, was measured on something else, or was
/// made while the machine was busy. Says whether it did. Blocks.
pub(crate) fn start_if_needed(app: &App) -> Result<bool, ApiError> {
    let environment = app.judge.environment().map_err(ApiError::internal)?;
    let stored = app.store(calibration::load)?;
    match stored {
        Some(stored) if stored.is_current(&environment) && !stored.busy() => return Ok(false),
        Some(stored) if stored.is_current(&environment) => {
            eprintln!("morecode: calibrating this machine again: it was busy the last time");
        }
        _ => eprintln!("morecode: calibrating this machine"),
    }
    start(app, References::OnFirstUse)?;
    Ok(true)
}

/// Every problem the catalog lists, and those whose files no longer load.
fn problems(app: &App) -> (Vec<Problem>, Vec<UntimedProblem>) {
    let catalog = app.catalog();
    let mut loaded = Vec::new();
    let mut unloadable = Vec::new();
    for slug in catalog.slugs() {
        match catalog.problem(slug) {
            Ok(problem) => loaded.extend(problem),
            Err(error) => unloadable.push(UntimedProblem {
                slug: slug.to_owned(),
                reason: error.to_string(),
            }),
        }
    }
    (loaded, unloadable)
}

/// The job: measures, and keeps what it measured.
fn measure(
    judge: &Judge,
    stores: &Stores,
    problems: &[Problem],
    mut failed: Vec<UntimedProblem>,
    pin: bool,
    context: &RunContext,
    report: &Report,
) -> CalibrationEnd {
    let token = context.cancel_token().clone();
    let cancel = CancelFn(move || token.is_cancelled());
    let control = Control {
        cancel: &cancel,
        cores: if pin { context.cores() } else { &[] },
    };
    let measured = judge.calibrate(
        problems,
        context.memory_mb(),
        &control,
        &mut |Progress { done, total, step }| {
            let slug = match step {
                Step::Benchmark => None,
                Step::Reference(slug) => Some(slug.to_owned()),
            };
            report.send(CalibrationEvent::Progress { done, total, slug });
        },
    );
    let measured = match measured {
        Ok(measured) => measured,
        Err(error) => {
            let outcome = match error {
                CalibrationError::Cancelled => CalibrationOutcome::Cancelled,
                CalibrationError::Failed(_) => CalibrationOutcome::Failed,
            };
            return CalibrationEnd::without_result(outcome, error.to_string());
        }
    };
    failed.extend(
        measured
            .failed
            .into_iter()
            .map(|(slug, reason)| UntimedProblem { slug, reason }),
    );
    let new = measured.calibration;
    let other_work = new.other_work.map(OtherWork::from);
    let kept = stores
        .with(|store| {
            let earlier = if new.loaded() {
                calibration::load(store)?
            } else {
                None
            };
            if let Err(why) = new.replaces(earlier.as_ref()) {
                return Ok(earlier.map(|earlier| (why, earlier)));
            }
            calibration::save(store, &new).map(|()| None)
        })
        .and_then(|saved| saved);
    match kept {
        Err(error) => CalibrationEnd::without_result(
            CalibrationOutcome::Failed,
            format!("the calibration was not kept: {error}"),
        ),
        Ok(Some((why, earlier))) => CalibrationEnd {
            outcome: CalibrationOutcome::Busy,
            speed_factor: Some(new.speed_factor),
            timed: 0,
            failed,
            other_work,
            error: Some(not_kept(&new, &earlier, why)),
        },
        Ok(None) => CalibrationEnd {
            outcome: CalibrationOutcome::Calibrated,
            speed_factor: Some(new.speed_factor),
            timed: new.problems.len(),
            failed,
            other_work,
            error: None,
        },
    }
}

/// Why `new` was not kept in place of `earlier`.
fn not_kept(new: &Calibration, earlier: &Calibration, why: NotKept) -> String {
    let other = new.other_work.unwrap_or(measured::OtherWork {
        busy_cpus: 0.0,
        cpus: 0.0,
        own_cpus: 0.0,
    });
    let beside = format!(
        "other work kept {:.1} of {} CPUs busy while it measured",
        other.busy_cpus,
        cpus(other.cpus)
    );
    let stays = format!(
        "the one made earlier on an idle machine (speed factor {:.2}) stays",
        earlier.speed_factor
    );
    match why {
        NotKept::Busy => format!(
            "{beside}, so this calibration (speed factor {:.2}) was not kept: {stays}",
            new.speed_factor
        ),
        NotKept::Slower => format!(
            "{beside}, and this calibration (speed factor {:.2}) reads {:.0}% slower than the \
             earlier one, so it was not kept: {stays}",
            new.speed_factor,
            (1.0 - new.speed_factor / earlier.speed_factor) * 100.0
        ),
    }
}

/// A count of CPUs as people write it: 12, or 1.5 under a quota.
pub(crate) fn cpus(cpus: f64) -> String {
    let rounded = (cpus * 10.0).round() / 10.0;
    format!("{rounded}")
}

fn log(end: &CalibrationEnd) {
    for line in log_lines(end) {
        eprintln!("morecode: {line}");
    }
}

/// What the server's log says of a calibration that ended.
fn log_lines(end: &CalibrationEnd) -> Vec<String> {
    let mut lines: Vec<String> = end
        .failed
        .iter()
        .map(|problem| {
            format!(
                "`{}` has no reference time: {}",
                problem.slug, problem.reason
            )
        })
        .collect();
    match (&end.error, end.speed_factor) {
        (Some(error), _) => lines.push(error.clone()),
        (None, Some(speed)) => lines.push(format!(
            "calibrated {} problems, speed factor {speed:.2}",
            end.timed
        )),
        (None, None) => {}
    }
    // Kept although the machine was busy, as there was nothing better: it is redone. One that
    // was not kept said so in its error, and the earlier one stays as it is.
    if end.outcome == CalibrationOutcome::Calibrated
        && let Some(other) = end.other_work.filter(|other| other.busy)
    {
        lines.push(format!(
            "other work kept {:.1} of {} CPUs busy while it measured; it is measured again at \
             the next start",
            other.busy_cpus,
            cpus(other.cpus)
        ));
    }
    lines
}

/// What a run of `problem` takes its limits and ratio from: its reference time on this machine,
/// timed now and kept if there is none (the problem's first run since the last calibration, or
/// since it changed). `None` when the runtime cannot say what this machine is; a reference that
/// cannot be timed gives a calibration without it, whose limits are the ceiling. Blocks.
///
/// Only the environment and this problem's time are filled in: nothing else decides a limit.
pub(crate) fn for_run(
    judge: &Judge,
    stores: &Stores,
    problem: &Problem,
    memory_mb: u64,
    control: &Control<'_>,
) -> Option<Calibration> {
    let environment = match judge.environment() {
        Ok(environment) => environment,
        Err(error) => {
            eprintln!("morecode: no time limit for `{}`: {error}", problem.slug);
            return None;
        }
    };
    let stored = stores
        .with(|store| calibration::reference(store, &problem.slug))
        .and_then(|stored| stored)
        .unwrap_or_else(|error| {
            eprintln!("morecode: cannot read a reference time: {error}");
            None
        })
        .filter(|time| time.is_for(&environment, problem));
    let time = stored.or_else(|| {
        match judge.time_reference(&environment, problem, memory_mb, control) {
            Ok(time) => {
                let kept = stores
                    .with(|store| calibration::save_reference(store, &problem.slug, &time))
                    .and_then(|kept| kept);
                if let Err(error) = kept {
                    eprintln!("morecode: a reference time was not kept: {error}");
                }
                Some(time)
            }
            // The run itself ends cancelled.
            Err(CalibrationError::Cancelled) => None,
            Err(error) => {
                eprintln!(
                    "morecode: `{}` has no reference time: {error}",
                    problem.slug
                );
                None
            }
        }
    });
    Some(Calibration {
        environment,
        benchmark_ns: 0,
        speed_factor: 0.0,
        problems: BTreeMap::from_iter(time.map(|time| (problem.slug.clone(), time))),
        other_work: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn made(busy_cpus: f64, speed_factor: f64) -> Calibration {
        Calibration {
            environment: measured::Environment {
                format: measured::FORMAT,
                runtime: "3.12".to_owned(),
                cpu: "x86_64 A CPU".to_owned(),
                sandbox: "rlimits".to_owned(),
            },
            benchmark_ns: 100_000_000,
            speed_factor,
            problems: BTreeMap::new(),
            other_work: Some(measured::OtherWork {
                busy_cpus,
                cpus: 12.0,
                own_cpus: 0.65,
            }),
        }
    }

    #[test]
    fn a_calibration_that_was_not_kept_says_why_and_what_stays() {
        let idle = made(0.7, 2.0);
        let busy = not_kept(&made(11.3, 0.77), &idle, NotKept::Busy);
        assert_eq!(
            busy,
            "other work kept 11.3 of 12 CPUs busy while it measured, so this calibration (speed \
             factor 0.77) was not kept: the one made earlier on an idle machine (speed factor \
             2.00) stays"
        );
        let slower = not_kept(&made(5.2, 1.5), &idle, NotKept::Slower);
        assert_eq!(
            slower,
            "other work kept 5.2 of 12 CPUs busy while it measured, and this calibration (speed \
             factor 1.50) reads 25% slower than the earlier one, so it was not kept: the one made \
             earlier on an idle machine (speed factor 2.00) stays"
        );
        assert_eq!(cpus(1.5), "1.5");
        assert_eq!(cpus(2.0), "2");
    }

    #[test]
    fn the_log_says_a_busy_calibration_is_redone_only_when_it_was_kept() {
        let end = |outcome, error: Option<&str>| CalibrationEnd {
            outcome,
            speed_factor: Some(0.77),
            timed: 0,
            failed: Vec::new(),
            other_work: made(11.3, 0.77).other_work.map(OtherWork::from),
            error: error.map(str::to_owned),
        };
        let kept = log_lines(&end(CalibrationOutcome::Calibrated, None));
        assert_eq!(kept.len(), 2, "{kept:?}");
        assert!(
            kept[1].ends_with("it is measured again at the next start"),
            "{kept:?}"
        );
        let not_kept = log_lines(&end(CalibrationOutcome::Busy, Some("not kept: 2.00 stays")));
        assert_eq!(not_kept, ["not kept: 2.00 stays"]);
    }

    #[test]
    fn a_calibration_that_never_ran_still_ends() {
        let (sender, events) = watch::channel(CalibrationEvent::Queued);
        drop(Report(sender));
        let CalibrationEvent::Finished(end) = events.borrow().clone() else {
            panic!("not finished");
        };
        assert_eq!(end.outcome, CalibrationOutcome::Cancelled);
        assert!(end.error.is_some());
    }

    #[test]
    fn an_end_is_not_replaced_when_the_job_lets_go() {
        let (sender, events) = watch::channel(CalibrationEvent::Queued);
        let report = Report(sender);
        report.end(CalibrationEnd::without_result(
            CalibrationOutcome::Failed,
            "why".to_owned(),
        ));
        drop(report);
        let CalibrationEvent::Finished(end) = events.borrow().clone() else {
            panic!("not finished");
        };
        assert_eq!(end.outcome, CalibrationOutcome::Failed);
        assert_eq!(end.error.as_deref(), Some("why"));
    }
}
