//! The Run and Submit pipeline: code in, a verdict and per-case results out.
//!
//! [`Judge::run`] prepares a fresh box with the harness, `solution.py` and the cases, runs the
//! bundled Python in the [sandbox](crate::sandbox), judges each case as its line arrives on file
//! descriptor 3, and sends [`Event`]s: one `Started` (at once, before anything runs), a `Case` per
//! case in order, and exactly one `Finished` with the [`Summary`]. It blocks the calling thread
//! until the run is over, which the sandbox requires (its death signal is tied to that thread).
//!
//! - **Run** ([`Mode::Run`]) judges every case the process reaches, wrong answers and all. The
//!   cases share one process, so when it stops early (a time or memory limit, a crash, an exit)
//!   the case it was on is reported with that verdict and the cases after it never run.
//! - **Submit** ([`Mode::Submit`]) stops at the first case that does not pass: the run is killed,
//!   and that case, with its input, output and expected value, is the last one reported. An
//!   accepted Submit is run twice more, and its summary reports the fastest of the three
//!   ([`TIMED_RUNS`]). One that asks to be [compared](Request::compare) runs the reference
//!   solution beside it, and a correct solution that costs far more is not accepted
//!   ([`comparison`](crate::comparison)).
//!
//! A case without an expected value (a custom case the user gave none) gets one from the
//! problem's reference solution, run first in the sandbox with the same limits; under the `custom`
//! checker, `check.py`'s `expected` makes it from the reference's call. The rules, the verdicts and
//! the state machine are in `docs/architecture/judge.md`, "Pipeline".

mod machine;
#[cfg(test)]
mod tests;

use std::fmt;
use std::io;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, OnceLock, mpsc};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use crate::check::{self, CheckJob, CheckRun, CheckRunner, Observed};
use crate::comparison::{self, Comparison, Cost};
use crate::harness::{self, CaseResult, Harness, Line, Report, SyntaxError};
use crate::pack::{self, Checker, Problem, ReturnType, Signature};
use crate::runtime::Runtime;
use crate::sandbox::{self, BoxFile, Ending, Hooks, Job, Outcome, Sandbox};

use machine::{End, Ended, Input, Judged, Machine, Prepared, exception_message, run_error_message};

/// The memory limit is never set below this, so the harness can start: without the cgroup the
/// sandbox caps the address space at twice the limit, and the harness's 64 MiB thread stack and
/// the interpreter need about 128 MiB of it.
pub const MEMORY_FLOOR: u64 = 64 << 20;

/// How many times an accepted Submit is timed, and the reference solution it is compared with.
pub const TIMED_RUNS: usize = 3;

/// What `stdout` and `stderr` keep of the process's own output (outside the cases).
const PROCESS_OUTPUT_KEPT: usize = 64 << 10;

/// What a [`CaseReport`] carries of a case's output (as JSON text) and of its message. Judging
/// uses the whole value; only what is sent on is cut.
pub const REPORTED_KEPT: usize = 64 << 10;

/// The limits a `check.py` run gets. It judges one case, or derives its expected value, and should
/// be quick. `output` bounds what an `expected` can return.
fn check_limits() -> sandbox::Limits {
    sandbox::Limits {
        memory: 256 << 20,
        cpu_time: Duration::from_secs(5),
        wall_time: Duration::from_secs(10),
        output: 16 << 20,
        ..sandbox::Limits::default()
    }
}

/// Run or Submit.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Mode {
    /// Every case given is judged and reported.
    Run,
    /// The cases are judged in order until one fails; that one is the last reported.
    Submit,
}

/// How a run, or one case of it, ended. Serialized (and [`as_str`](Self::as_str)) in
/// snake_case: `accepted`, `too_slow`, `too_much_memory`, `too_slow_and_too_much_memory`,
/// `wrong_answer`, `time_limit`, `memory_limit`, `runtime_error`, `syntax_error`, `cancelled`,
/// `internal_error`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    /// Every case passed (for a case: it passed).
    Accepted,
    /// Every case passed, but a Submit took far more CPU time than the reference solution.
    TooSlow,
    /// Every case passed, but a Submit used far more memory than the reference solution.
    TooMuchMemory,
    /// Every case passed, but a Submit cost far more of both.
    TooSlowAndTooMuchMemory,
    /// The checker rejected an answer.
    WrongAnswer,
    /// The run passed its CPU or wall-clock time limit.
    TimeLimit,
    /// The run passed its memory limit, or the code raised `MemoryError`.
    MemoryLimit,
    /// The code raised, crashed, exited, or failed to load (its top level raised, or it lacks the
    /// class or the method); or its results passed the output limit.
    RuntimeError,
    /// `solution.py` does not compile.
    SyntaxError,
    /// The caller cancelled the run.
    Cancelled,
    /// The judge could not judge: the sandbox or the installation failed, a checker failed, the
    /// harness's results were unreadable, or a case had no expected value.
    InternalError,
}

impl Verdict {
    /// Every verdict, in the order above.
    pub const ALL: [Verdict; 11] = [
        Verdict::Accepted,
        Verdict::TooSlow,
        Verdict::TooMuchMemory,
        Verdict::TooSlowAndTooMuchMemory,
        Verdict::WrongAnswer,
        Verdict::TimeLimit,
        Verdict::MemoryLimit,
        Verdict::RuntimeError,
        Verdict::SyntaxError,
        Verdict::Cancelled,
        Verdict::InternalError,
    ];

    /// The verdict's name, as recorded: the passing one is exactly `accepted`.
    pub fn as_str(self) -> &'static str {
        match self {
            Verdict::Accepted => "accepted",
            Verdict::TooSlow => "too_slow",
            Verdict::TooMuchMemory => "too_much_memory",
            Verdict::TooSlowAndTooMuchMemory => "too_slow_and_too_much_memory",
            Verdict::WrongAnswer => "wrong_answer",
            Verdict::TimeLimit => "time_limit",
            Verdict::MemoryLimit => "memory_limit",
            Verdict::RuntimeError => "runtime_error",
            Verdict::SyntaxError => "syntax_error",
            Verdict::Cancelled => "cancelled",
            Verdict::InternalError => "internal_error",
        }
    }
}

impl fmt::Display for Verdict {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// One case to run, in canonical form (as [`pack::load`] and the progress module give them).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TestCase {
    /// One JSON value per parameter.
    pub args: Vec<Json>,
    /// The expected value; `None` to have the reference solution give it.
    pub expected: Option<Json>,
}

impl From<&pack::Case> for TestCase {
    fn from(case: &pack::Case) -> Self {
        Self {
            args: case.args.clone(),
            expected: Some(case.expected.clone()),
        }
    }
}

impl TestCase {
    /// Every case of a problem, in order: what Submit runs.
    pub fn all_of(problem: &Problem) -> Vec<TestCase> {
        problem.cases.iter().map(TestCase::from).collect()
    }
}

/// The limits of one run (of the whole process: Python's start-up, loading the solution and
/// every case).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Limits {
    /// CPU time of every process of the run together.
    pub cpu_time: Duration,
    /// Time on the wall clock.
    pub wall_time: Duration,
    /// Bytes of memory. Never below [`MEMORY_FLOOR`].
    pub memory: u64,
}

impl Limits {
    /// `cpu_time` of CPU, twice that plus a second of wall clock, and `memory_mb` MiB.
    pub fn new(cpu_time: Duration, memory_mb: u32) -> Self {
        Self {
            cpu_time,
            wall_time: Self::wall_for(cpu_time),
            memory: u64::from(memory_mb) << 20,
        }
    }

    pub(crate) fn wall_for(cpu_time: Duration) -> Duration {
        cpu_time * 2 + Duration::from_secs(1)
    }
}

/// Whether the caller wants the run to stop. Asked every few milliseconds while a process of the
/// run (the solution, the reference, `check.py`) runs, and between the steps of a run; it must be
/// cheap.
///
/// A crate that holds both this trait and another crate's token cannot implement one for the
/// other (neither is its own), so a token from elsewhere, such as the scheduler's
/// `morecode_core::scheduler::CancelToken`, comes in through [`CancelFn`]:
///
/// ```ignore
/// let token = job.cancel_token().clone();
/// let cancel = CancelFn(move || token.is_cancelled());
/// let control = Control { cancel: &cancel, cores: job.cores() };
/// ```
///
/// An [`AtomicBool`] (or an `Arc` of one) that the token's `on_cancel` callback sets works too.
pub trait Cancel: Sync {
    fn is_cancelled(&self) -> bool;
}

/// A closure as a [`Cancel`]: `CancelFn(move || token.is_cancelled())`.
#[derive(Clone, Copy)]
pub struct CancelFn<F>(pub F);

impl<F: Fn() -> bool + Sync> Cancel for CancelFn<F> {
    fn is_cancelled(&self) -> bool {
        (self.0)()
    }
}

impl<F> fmt::Debug for CancelFn<F> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("CancelFn(..)")
    }
}

impl Cancel for AtomicBool {
    fn is_cancelled(&self) -> bool {
        self.load(Ordering::SeqCst)
    }
}

impl<T: Cancel + ?Sized + Send> Cancel for Arc<T> {
    fn is_cancelled(&self) -> bool {
        (**self).is_cancelled()
    }
}

impl<T: Cancel + ?Sized> Cancel for &T {
    fn is_cancelled(&self) -> bool {
        (**self).is_cancelled()
    }
}

/// Never cancelled.
#[derive(Debug, Clone, Copy, Default)]
pub struct Never;

impl Cancel for Never {
    fn is_cancelled(&self) -> bool {
        false
    }
}

/// What the caller (the scheduler) gives a run besides the request.
#[derive(Clone, Copy)]
pub struct Control<'a> {
    /// Cancellation: once it says so, the solution is killed within a few milliseconds and the
    /// run ends `cancelled`, unless its verdict was already known.
    pub cancel: &'a dyn Cancel,
    /// The CPU ids to pin every process of the run to; empty to leave them unpinned.
    pub cores: &'a [usize],
}

impl Default for Control<'static> {
    fn default() -> Self {
        Self {
            cancel: &Never,
            cores: &[],
        }
    }
}

impl fmt::Debug for Control<'_> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Control")
            .field("cancelled", &self.cancel.is_cancelled())
            .field("cores", &self.cores)
            .finish()
    }
}

/// One run to judge.
#[derive(Debug, Clone, Copy)]
pub struct Request<'a> {
    pub problem: &'a Problem,
    /// The user's `solution.py`.
    pub code: &'a str,
    pub mode: Mode,
    /// The cases, in the order to run and report them. Submit runs [`TestCase::all_of`].
    pub cases: &'a [TestCase],
    /// A Submit that compares with the reference loosens the times where the reference is slow.
    pub limits: Limits,
    /// Whether a Submit runs the reference solution too, on the same cases, and is not accepted
    /// when it costs far more ([`Comparison`]). A Run never does.
    pub compare: bool,
}

/// Why [`Judge::run`] refused a request: nothing ran and no event was sent.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refused {
    /// The request has no case: there is nothing to judge, and `accepted` on 0 of 0 would be a
    /// lie.
    NoCases,
}

impl fmt::Display for Refused {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Refused::NoCases => f.write_str("a run needs at least one case"),
        }
    }
}

impl std::error::Error for Refused {}

/// What a run sends, in this order: `Started`, the cases, `Finished`. A compared Submit sends
/// each [`Step`] as it begins.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Event {
    /// The run has begun; `total` cases are to run. Sent at once, before the reference solution
    /// (for cases without an expected value) or the solution runs.
    Started { total: usize },
    /// A Submit that is [compared](Request::compare) goes on to its next step.
    Step { step: Step },
    /// One case, judged; cases come in order from 0.
    Case(CaseReport),
    /// The run is over; nothing follows.
    Finished(Summary),
}

/// What a compared Submit is doing, in this order. One that a limit or a failure ends stops at
/// the step it reached.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Step {
    /// The reference solution runs.
    Reference,
    /// The solution runs: its cases follow.
    Solution,
    /// Every case passed; the two are timed again, in turns.
    Comparing,
}

/// One case's result.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CaseReport {
    /// The case's position in [`Request::cases`], from 0.
    pub index: usize,
    pub verdict: Verdict,
    /// The method call alone, in nanoseconds of CPU time; `None` for a case stopped by a limit or a crash
    /// before it returned.
    pub time_ns: Option<u64>,
    /// The arguments, one JSON value per parameter.
    pub input: Vec<Json>,
    /// The expected value, given or from the reference; `None` when there is none.
    pub expected: Option<Json>,
    /// What came back: the return value, or under `in-place` the argument after the call; `None`
    /// when the call did not return. Past [`REPORTED_KEPT`] bytes of JSON it is a string instead:
    /// the JSON text cut there, with a note of the whole size (and `output_truncated` is true).
    pub output: Option<Json>,
    /// Whether `output` was cut. It was judged whole.
    pub output_truncated: bool,
    /// Why it did not pass: the checker's reason, the exception with its traceback, the limit;
    /// cut at [`REPORTED_KEPT`] bytes.
    pub message: Option<String>,
    /// What the case printed to `sys.stdout`, cut at 64 KiB.
    pub stdout: String,
    /// What the case printed to `sys.stderr`, cut at 64 KiB.
    pub stderr: String,
}

/// The end of a run.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Summary {
    pub verdict: Verdict,
    /// Cases that passed.
    pub passed: u32,
    /// Cases in the request.
    pub total: u32,
    /// The sum of the cases' call times, in nanoseconds of CPU time; `None` when no case returned.
    /// For a Submit in which every case passed it is the fastest of [`TIMED_RUNS`] executions, as
    /// other work only ever slows a run, and so can differ from the sum of the
    /// [`CaseReport::time_ns`] sent, which are the first's; `memory_bytes`, `cpu_time_ns` and
    /// `wall_time_ns` are those of the same execution.
    pub runtime_ns: Option<u64>,
    /// The solution next to the reference; only for a Submit that asked for it
    /// ([`Request::compare`]) and passed every case, whatever its verdict, or was stopped by the
    /// time limit ([`Comparison::stopped`]).
    pub comparison: Option<Comparison>,
    /// Why a Submit that asked for it was not compared, though it passed every case: the
    /// reference solution failed. It is accepted, as nothing says it costs too much.
    pub not_compared: Option<String>,
    /// Peak memory of the run less the empty harness's ([`Judge::baseline_memory`]), in bytes;
    /// `None` without the sandbox's cgroup layer, when the empty run's could not be measured, or
    /// for a run that ended before it was read.
    pub memory_bytes: Option<u64>,
    /// CPU time of the solution's whole process (Python's start-up, loading the solution, every
    /// case), in nanoseconds, as the time limit counts it; `None` when the sandbox cannot tell
    /// (bubblewrap without the cgroup) or nothing ran.
    pub cpu_time_ns: Option<u64>,
    /// Wall-clock time of the solution's whole process, in nanoseconds; `None` when nothing ran.
    pub wall_time_ns: Option<u64>,
    /// The case the verdict comes from, when it comes from one.
    pub failed_case: Option<usize>,
    /// Why, when no case says it: the syntax error, the load error's traceback, the limit, the
    /// internal error.
    pub error: Option<String>,
    /// Where the syntax error is, for the editor.
    pub syntax_error: Option<SyntaxError>,
    /// What the process wrote to stdout outside the cases (at import), cut at 64 KiB.
    pub stdout: String,
    /// What the process wrote to stderr outside the cases, cut at 64 KiB.
    pub stderr: String,
}

/// Runs solutions: the sandbox and the bundled runtime of this machine, and the memory of an
/// empty run, measured once. Make one per process and share it.
#[derive(Debug)]
pub struct Judge {
    sandbox: Sandbox,
    runtime: Runtime,
    /// The empty run's peak, once measured; a failed measure is not kept, so the next run tries
    /// again.
    baseline: OnceLock<u64>,
    /// The bundled Python's `sys.version`, once asked.
    version: OnceLock<String>,
}

impl Judge {
    pub fn new(sandbox: Sandbox, runtime: Runtime) -> Self {
        Self {
            sandbox,
            runtime,
            baseline: OnceLock::new(),
            version: OnceLock::new(),
        }
    }

    pub fn sandbox(&self) -> &Sandbox {
        &self.sandbox
    }

    pub fn runtime(&self) -> &Runtime {
        &self.runtime
    }

    /// The peak memory of an empty run, in bytes: the harness loading a `Solution` whose one
    /// method does nothing, with no case. Measured on first use and taken off every run's peak;
    /// kept for the `Judge`'s life once measured. `None` without the cgroup layer, which alone
    /// measures memory, or when that run failed (it is tried again next time).
    pub fn baseline_memory(&self) -> Option<u64> {
        if let Some(&baseline) = self.baseline.get() {
            return Some(baseline);
        }
        let limits = sandbox::Limits {
            cpu_time: Duration::from_secs(5),
            wall_time: Duration::from_secs(10),
            ..sandbox::Limits::default()
        };
        let outcome = self.empty_run(limits, &[], &Never).ok()?;
        let peak = (outcome.ending == Ending::Exited(0))
            .then_some(outcome.usage.peak_memory)
            .flatten()?;
        Some(*self.baseline.get_or_init(|| peak))
    }

    /// The bundled Python's `sys.version`: its version and when it was built.
    pub(crate) fn python_version(&self) -> Result<String, String> {
        if let Some(version) = self.version.get() {
            return Ok(version.clone());
        }
        let job = Job::new(self.runtime.python())
            .read_only(self.runtime.root())
            .args(["-I", "-B", "-c", "import sys; print(sys.version)"]);
        let outcome = self
            .sandbox
            .run(&job)
            .map_err(|error| format!("the sandbox failed: {error}"))?;
        let version = String::from_utf8_lossy(&outcome.stdout.bytes);
        let version = version.trim();
        if outcome.ending != Ending::Exited(0) || version.is_empty() {
            return Err(format!(
                "the bundled Python did not say its version ({})",
                describe(outcome.ending)
            ));
        }
        Ok(self.version.get_or_init(|| version.to_owned()).clone())
    }

    /// A sandbox job running the harness over `count` `cases`, within `limits`.
    pub(crate) fn run_job<'c>(
        &self,
        harness: &Harness,
        code: &str,
        cases: impl IntoIterator<Item = &'c [Json]>,
        limits: &Limits,
        count: usize,
        cores: &[usize],
    ) -> Job {
        let limits = sandbox_limits(limits, count);
        self.job(harness, code, cases, limits, cores)
    }

    /// One execution of `job` for its timings alone: nothing is judged. An error unless the
    /// process ended cleanly and all `cases` cases returned.
    pub(crate) fn timed(
        &self,
        job: &Job,
        cases: usize,
        cancel: &dyn Cancel,
    ) -> Result<(Timing, Report), Untimed> {
        if cancel.is_cancelled() {
            return Err(Untimed::Cancelled);
        }
        let stop = || cancel.is_cancelled();
        let hooks = Hooks {
            stop: Some(&stop),
            results: None,
        };
        let outcome = self
            .sandbox
            .run_with(job, hooks)
            .map_err(|error| Untimed::Failed(format!("the sandbox failed: {error}")))?;
        match outcome.ending {
            Ending::Stopped => return Err(Untimed::Cancelled),
            Ending::Exited(0) if !outcome.results.truncated => {}
            ending => {
                let stderr = String::from_utf8_lossy(&outcome.stderr.bytes);
                return Err(Untimed::Failed(format!(
                    "the run did not finish ({}) {}",
                    describe(ending),
                    machine::tail(stderr.trim())
                )));
            }
        }
        let report = Report::parse(&outcome.results.bytes)
            .map_err(|error| Untimed::Failed(format!("unreadable results: {error}")))?;
        if let Some(error) = &report.error {
            return Err(Untimed::Failed(run_error_message(error)));
        }
        if report.cut_off || report.cases.len() != cases {
            return Err(Untimed::Failed(format!(
                "{} of {cases} cases ran",
                report.cases.len()
            )));
        }
        let mut runtime_ns = 0_u64;
        for case in &report.cases {
            if let harness::Outcome::Exception(error) = &case.outcome {
                return Err(Untimed::Failed(format!(
                    "case {} raised {}: {}",
                    case.case + 1,
                    error.type_name,
                    error.message
                )));
            }
            runtime_ns = runtime_ns.saturating_add(case.time_ns);
        }
        let timing = Timing {
            runtime_ns,
            memory_bytes: self.memory_used(&outcome),
            cpu_time: outcome.usage.cpu_time,
            wall_time: outcome.usage.wall_time,
        };
        Ok((timing, report))
    }

    /// The run's peak memory less the empty harness's. Only with a peak to take it from: without
    /// the cgroup there is never a baseline, and asking would run the empty harness every time.
    fn memory_used(&self, outcome: &Outcome) -> Option<u64> {
        outcome.usage.peak_memory.and_then(|peak| {
            self.baseline_memory()
                .map(|baseline| peak.saturating_sub(baseline))
        })
    }

    /// For a Submit in which every case passed: runs it [`TIMED_RUNS`] − 1 more times, puts the
    /// fastest execution's measures in `summary`, and judges them against `beside`, the reference's
    /// job and first execution. The reference is then run as often, in turns, so that whatever
    /// slows the machine meanwhile slows both; when one execution of each already takes
    /// [`comparison::SHORT`], they are run again only for a close call. A repeat that fails, or is cancelled, is left
    /// out: every case is known to pass.
    fn settle(
        &self,
        job: &Job,
        beside: Option<&Beside<'_>>,
        cases: usize,
        cancel: &dyn Cancel,
        summary: &mut Summary,
    ) {
        // What the summary says of the first execution.
        let nanos = |ns: Option<u64>| ns.map(Duration::from_nanos);
        let (Some(runtime_ns), Some(wall_time)) = (summary.runtime_ns, nanos(summary.wall_time_ns))
        else {
            return;
        };
        let mut runs = vec![Timing {
            runtime_ns,
            memory_bytes: summary.memory_bytes,
            cpu_time: nanos(summary.cpu_time_ns),
            wall_time,
        }];
        let mut reference: Vec<Timing> = beside.iter().map(|beside| beside.first).collect();
        let executions = beside.map_or(TIMED_RUNS, |beside| {
            let [solution, reference] = [runs[0].cost(), beside.first.cost()];
            let together = solution.runtime_ns.saturating_add(reference.runtime_ns);
            Comparison::new(beside.limits, solution, reference).runs(Duration::from_nanos(together))
        });
        for round in 1..executions {
            let mut both = [
                (Some(job), &mut runs),
                (beside.map(|beside| &beside.job), &mut reference),
            ];
            // The reference ran first, so each goes first in turn.
            if round % 2 == 0 {
                both.reverse();
            }
            for (job, runs) in both {
                if let Some(job) = job
                    && let Ok((timing, _)) = self.timed(job, cases, cancel)
                {
                    runs.push(timing);
                }
            }
        }
        let fastest = |runs: &[Timing]| runs.iter().copied().min_by_key(|run| run.runtime_ns);
        let Some(best) = fastest(&runs) else { return };
        let ns = |time: Duration| u64::try_from(time.as_nanos()).unwrap_or(u64::MAX);
        summary.runtime_ns = Some(best.runtime_ns);
        summary.memory_bytes = best.memory_bytes;
        summary.cpu_time_ns = best.cpu_time.map(ns);
        summary.wall_time_ns = Some(ns(best.wall_time));
        if let Some((beside, reference)) = beside.zip(fastest(&reference)) {
            let compared = Comparison::new(beside.limits, best.cost(), reference.cost());
            summary.verdict = compared.verdict();
            summary.comparison = Some(compared);
        }
    }

    /// The reference solution's first execution, on the cases of `request`, and the job to run it
    /// again.
    fn beside<'a>(
        &self,
        request: &Request<'a>,
        prepared: &[Prepared],
        control: &Control<'_>,
    ) -> Result<Beside<'a>, Untimed> {
        let problem = request.problem;
        let harness = Harness::for_problem(&problem.meta);
        // It decides how long the solution gets, so it gets the longest itself.
        let limits = Limits {
            cpu_time: comparison::LONGEST_STOP,
            wall_time: Limits::wall_for(comparison::LONGEST_STOP),
            ..request.limits
        };
        let args = prepared.iter().map(|p| p.case.args.as_slice());
        let limits = sandbox_limits(&limits, prepared.len());
        let job = self.job(&harness, &problem.reference, args, limits, control.cores);
        let (first, _) = self.timed(&job, prepared.len(), control.cancel)?;
        Ok(Beside {
            job,
            first,
            limits: &problem.meta.limits,
        })
    }

    /// The empty harness (a `Solution` whose one method does nothing, no case), run afresh.
    fn empty_run(
        &self,
        limits: sandbox::Limits,
        cores: &[usize],
        cancel: &dyn Cancel,
    ) -> io::Result<Outcome> {
        let harness = Harness::new(
            Signature {
                class: "Solution".to_owned(),
                method: "f".to_owned(),
                params: Vec::new(),
                returns: ReturnType::None,
            },
            false,
        );
        let code = "class Solution:\n    def f(self):\n        pass\n";
        let job = self.job(&harness, code, std::iter::empty(), limits, cores);
        let stop = || cancel.is_cancelled();
        let hooks = Hooks {
            stop: Some(&stop),
            results: None,
        };
        self.sandbox.run_with(&job, hooks)
    }

    /// Whether the installation works, asked after a run ended in a way only a broken one or the
    /// user's own code can (an exit code but 0, a signal): the empty harness, run afresh with the
    /// same limits, must end cleanly with nothing to say. `Err` says why it did not; `Ok(false)`
    /// means the caller cancelled it.
    fn installation_works(
        &self,
        limits: sandbox::Limits,
        control: &Control<'_>,
    ) -> Result<bool, String> {
        let outcome = self
            .empty_run(limits, control.cores, control.cancel)
            .map_err(|error| format!("the sandbox failed: {error}"))?;
        if outcome.ending == Ending::Stopped {
            return Ok(false);
        }
        let report = Report::parse(&outcome.results.bytes);
        let clean = outcome.ending == Ending::Exited(0)
            && matches!(&report, Ok(report) if report.error.is_none() && report.cases.is_empty() && !report.cut_off);
        if clean {
            return Ok(true);
        }
        let stderr = String::from_utf8_lossy(&outcome.stderr.bytes);
        let said = stderr.trim();
        let said = if said.is_empty() {
            "it wrote nothing on stderr".to_owned()
        } else {
            machine::tail(said)
        };
        Err(format!(
            "the installation is broken: an empty solution fails too ({}): {said}",
            describe(outcome.ending)
        ))
    }

    /// Runs `request` to its end and returns its summary, sending every event to `events` as it
    /// happens (`Finished` carries the same summary). `Started` is sent first, at once.
    ///
    /// `events` is called from this thread and, while the solution runs, from one other thread
    /// this call starts and joins; never from two at once, and always in order.
    ///
    /// A request with no case is refused: nothing runs and no event is sent.
    pub fn run(
        &self,
        request: &Request<'_>,
        control: &Control<'_>,
        events: &mut (dyn FnMut(Event) + Send),
    ) -> Result<Summary, Refused> {
        if request.cases.is_empty() {
            return Err(Refused::NoCases);
        }
        let mut summary = None;
        // At once, so whoever shows the run sees it begin, before the reference solution runs.
        events(Event::Started {
            total: request.cases.len(),
        });
        let prepared = self.prepare(request, control);
        let mut machine = Machine::started(request.mode, &prepared);
        let mut send = |sent: Vec<Event>, summary: &mut Option<Summary>| {
            for event in sent {
                if let Event::Finished(done) = &event {
                    *summary = Some(done.clone());
                }
                events(event);
            }
        };
        if control.cancel.is_cancelled() {
            send(machine.feed(Input::Cancel), &mut summary);
            return Ok(summary.expect("a cancelled run is finished"));
        }

        // The reference goes first: how long it takes says how long the solution may.
        let mut not_compared = None;
        let compare = request.compare && request.mode == Mode::Submit;
        let step = |step| vec![Event::Step { step }];
        let beside = if compare {
            send(step(Step::Reference), &mut summary);
            match self.beside(request, &prepared, control) {
                Ok(beside) => {
                    send(step(Step::Solution), &mut summary);
                    Some(beside)
                }
                Err(Untimed::Cancelled) => {
                    send(machine.feed(Input::Cancel), &mut summary);
                    return Ok(summary.expect("a cancelled run is finished"));
                }
                Err(Untimed::Failed(why)) => {
                    not_compared = Some(format!("the reference solution failed: {why}"));
                    None
                }
            }
        } else {
            None
        };
        let limits = beside.as_ref().map_or(request.limits, |beside| {
            let took = beside.first.cpu_time.unwrap_or(beside.first.wall_time);
            comparison::with_reference(request.limits, took)
        });

        let problem = request.problem;
        let harness = Harness::for_problem(&problem.meta);
        let limits = sandbox_limits(&limits, prepared.len());
        let args = prepared.iter().map(|p| p.case.args.as_slice());
        let job = self.job(&harness, request.code, args, limits.clone(), control.cores);
        let runner = SandboxRunner {
            judge: self,
            cores: control.cores,
            cancel: control.cancel,
        };
        let judging = Judging {
            problem,
            cases: &prepared,
            runner: &runner,
        };
        let early = AtomicBool::new(false);
        let stop = || early.load(Ordering::SeqCst) || control.cancel.is_cancelled();

        // `check.py` runs in the sandbox too: judging its cases while the solution runs would
        // take CPU from it and skew its times, so they are judged after it ends.
        let streaming = !matches!(problem.meta.checker, Checker::Custom);
        let (outcome, mut lines) = if streaming {
            let (results, chunks) = mpsc::channel::<Vec<u8>>();
            std::thread::scope(|scope| {
                let reader = scope.spawn(|| {
                    let mut lines = Lines::default();
                    for chunk in chunks {
                        // Once the verdict is known (or the run cancelled), the backlog is only
                        // counted: judging it would hold up the end of the run for nothing.
                        if !machine.decided() && control.cancel.is_cancelled() {
                            send(machine.feed(Input::Cancel), &mut summary);
                        }
                        if machine.decided() {
                            lines.skip(&chunk);
                            continue;
                        }
                        for line in lines.push(&chunk) {
                            if machine.decided() {
                                break;
                            }
                            if control.cancel.is_cancelled() {
                                send(machine.feed(Input::Cancel), &mut summary);
                                break;
                            }
                            send(machine.feed(judging.input(&line)), &mut summary);
                            if machine.wants_stop() {
                                early.store(true, Ordering::SeqCst);
                            }
                        }
                    }
                    lines
                });
                let hooks = Hooks {
                    stop: Some(&stop),
                    results: Some(results),
                };
                let outcome = self.sandbox.run_with(&job, hooks);
                let lines = reader
                    .join()
                    .unwrap_or_else(|panic| std::panic::resume_unwind(panic));
                (outcome, lines)
            })
        } else {
            let hooks = Hooks {
                stop: Some(&stop),
                results: None,
            };
            (self.sandbox.run_with(&job, hooks), Lines::default())
        };

        let outcome = match outcome {
            Ok(outcome) => outcome,
            Err(error) => {
                let why = format!("the sandbox failed: {error}");
                send(
                    machine.feed(Input::End(Ended::new(End::Broken(why)))),
                    &mut summary,
                );
                return Ok(summary.expect("an ended run is finished"));
            }
        };
        // What the reader did not see: everything when nothing streamed.
        let unseen = outcome.results.bytes.get(lines.seen..).unwrap_or_default();
        for line in lines.push(unseen) {
            if machine.decided() {
                break;
            }
            // Judging may run `check.py`, which a cancel stops: then the cancel is the news.
            let input = judging.input(&line);
            if control.cancel.is_cancelled() {
                send(machine.feed(Input::Cancel), &mut summary);
                break;
            }
            send(machine.feed(input), &mut summary);
        }
        let clean_exit = outcome.ending == Ending::Exited(0) && !outcome.results.truncated;
        if clean_exit && !lines.rest.is_empty() {
            let why = "the last result line has no newline".to_owned();
            send(machine.feed(Input::Protocol(why)), &mut summary);
        }
        let how = match outcome.ending {
            // The user's code can exit with any code (`os._exit`) or crash, and so can a broken
            // installation (a missing module, a library that will not load, bubblewrap unable to
            // start Python): the empty harness, run afresh, tells them apart.
            Ending::Exited(code) if code != 0 && !machine.decided() => {
                self.ask_installation(&limits, control, End::Exited(code))
            }
            Ending::Signaled(signal) if !machine.decided() => {
                self.ask_installation(&limits, control, End::Signaled(signal))
            }
            Ending::Exited(code) => End::Exited(code),
            Ending::Signaled(signal) => End::Signaled(signal),
            Ending::MemoryLimit => End::MemoryLimit,
            Ending::TimeLimit(clock) => End::TimeLimit(clock),
            Ending::Stopped => End::Stopped,
        };
        if how == End::Stopped && control.cancel.is_cancelled() && !machine.decided() {
            send(machine.feed(Input::Cancel), &mut summary);
        }
        if !machine.is_finished() {
            let ended = Ended {
                how,
                memory: self.memory_used(&outcome),
                cpu_time: outcome.usage.cpu_time,
                wall_time: Some(outcome.usage.wall_time),
                truncated: outcome.results.truncated,
                stdout: text(&outcome.stdout),
                stderr: text(&outcome.stderr),
            };
            let mut sent = machine.feed(Input::End(ended));
            if request.mode == Mode::Submit {
                let finished = sent.pop();
                // The run's end can be what judged the last cases: they go before the repeats.
                send(std::mem::take(&mut sent), &mut summary);
                if let Some(Event::Finished(mut done)) = finished {
                    let beside = beside.as_ref();
                    match (done.verdict, beside) {
                        (Verdict::Accepted, _) => {
                            if beside.is_some() {
                                send(step(Step::Comparing), &mut summary);
                            }
                            self.settle(&job, beside, prepared.len(), control.cancel, &mut done);
                            done.not_compared = not_compared;
                        }
                        (Verdict::TimeLimit, Some(beside)) => {
                            done.comparison = Some(Comparison::stopped(
                                beside.limits,
                                done.cpu_time_ns.unwrap_or(0),
                                beside.first.cost(),
                            ));
                        }
                        _ => {}
                    }
                    sent.push(Event::Finished(done));
                }
            }
            send(sent, &mut summary);
        }
        Ok(summary.expect("every run ends with a summary"))
    }

    /// How a run that ended `how` (an exit code but 0, or a signal) is to be read: as it is when
    /// the installation works, as broken when it does not, as stopped when the caller cancelled
    /// while it was being asked.
    fn ask_installation(&self, limits: &sandbox::Limits, control: &Control<'_>, how: End) -> End {
        match self.installation_works(limits.clone(), control) {
            Ok(true) => how,
            Ok(false) => End::Stopped,
            Err(why) => End::Broken(why),
        }
    }

    /// The cases with their expected values, those missing taken from the reference solution.
    fn prepare(&self, request: &Request<'_>, control: &Control<'_>) -> Vec<Prepared> {
        let mut prepared: Vec<Prepared> = request
            .cases
            .iter()
            .map(|case| Prepared {
                case: pack::Case {
                    args: case.args.clone(),
                    expected: case.expected.clone().unwrap_or(Json::Null),
                },
                missing: case.expected.is_none().then(String::new),
            })
            .collect();
        let wanting: Vec<usize> = (0..prepared.len())
            .filter(|&i| prepared[i].missing.is_some())
            .collect();
        if wanting.is_empty() {
            return prepared;
        }
        let problem = request.problem;
        let fill = |prepared: &mut Vec<Prepared>, why: &str| {
            for &i in &wanting {
                prepared[i].missing = Some(format!("this case has no expected value: {why}"));
            }
        };
        // `progress` refuses such a case when it is added; a caller that did not is told here.
        if !problem.derives_expected() {
            fill(
                &mut prepared,
                &format!(
                    "the custom checker of `{}` needs one: its check.py has no `expected` to \
                     derive it",
                    problem.slug
                ),
            );
            return prepared;
        }
        if control.cancel.is_cancelled() {
            fill(&mut prepared, "the run was cancelled");
            return prepared;
        }
        let harness = Harness::for_problem(&problem.meta);
        let limits = sandbox_limits(&request.limits, wanting.len());
        let args = wanting.iter().map(|&i| prepared[i].case.args.as_slice());
        let job = self.job(&harness, &problem.reference, args, limits, control.cores);
        let stop = || control.cancel.is_cancelled();
        let hooks = Hooks {
            stop: Some(&stop),
            results: None,
        };
        let outcome = match self.sandbox.run_with(&job, hooks) {
            Ok(outcome) => outcome,
            Err(error) => {
                fill(
                    &mut prepared,
                    &format!("the reference solution could not run: {error}"),
                );
                return prepared;
            }
        };
        if let Some(why) = broken(&outcome) {
            fill(&mut prepared, &why);
            return prepared;
        }
        let report = match Report::parse(&outcome.results.bytes) {
            Ok(report) => report,
            Err(error) => {
                fill(
                    &mut prepared,
                    &format!("the reference solution's results are unreadable: {error}"),
                );
                return prepared;
            }
        };
        if let Some(error) = report.error {
            fill(
                &mut prepared,
                &format!(
                    "the reference solution did not load: {}",
                    run_error_message(&error)
                ),
            );
            return prepared;
        }
        let runner = SandboxRunner {
            judge: self,
            cores: control.cores,
            cancel: control.cancel,
        };
        for (k, &i) in wanting.iter().enumerate() {
            let target = &mut prepared[i];
            let answer = match report.cases.get(k).map(|case| &case.outcome) {
                // Deriving starts a process per case under `custom`: none after a cancel.
                _ if control.cancel.is_cancelled() => Err("the run was cancelled".to_owned()),
                Some(harness::Outcome::Ok {
                    rejected: Some(why),
                    ..
                }) => Err(format!(
                    "the reference solution's answer was rejected: {why}"
                )),
                Some(harness::Outcome::Ok { output, after, .. }) => {
                    let after = after.as_deref().unwrap_or_default();
                    let observed = Observed { output, after };
                    expected_of(problem, &target.case.args, observed, &runner)
                }
                Some(harness::Outcome::Exception(error)) => Err(format!(
                    "the reference solution raised {}: {}",
                    error.type_name, error.message
                )),
                None => Err(format!(
                    "the reference solution did not finish it ({})",
                    describe(outcome.ending)
                )),
            };
            match answer {
                Ok(expected) => {
                    target.case.expected = expected;
                    target.missing = None;
                }
                Err(why) => {
                    target.missing = Some(format!("this case has no expected value: {why}"));
                }
            }
        }
        prepared
    }

    /// A sandbox job running the harness over `cases` with `code` as `solution.py`.
    fn job<'c>(
        &self,
        harness: &Harness,
        code: &str,
        cases: impl IntoIterator<Item = &'c [Json]>,
        limits: sandbox::Limits,
        cores: &[usize],
    ) -> Job {
        let mut job = Job::new(self.runtime.python())
            .read_only(self.runtime.root())
            .args(Harness::ARGS)
            .limits(limits)
            .cores(cores.to_vec());
        for (name, contents) in harness.files(code, cases) {
            job = job.file(BoxFile::new(name, contents).expect("the harness's names are plain"));
        }
        job
    }
}

/// The expected value of a case, from the reference solution's call on its `args`: what it
/// returned, under `in-place` the named argument after the call, under `custom` what `check.py`'s
/// `expected` makes of the call.
fn expected_of(
    problem: &Problem,
    args: &[Json],
    observed: Observed<'_>,
    runner: &dyn CheckRunner,
) -> Result<Json, String> {
    match &problem.meta.checker {
        Checker::Custom => check::derive_expected(problem, args, observed, runner)
            .map_err(|error| format!("`expected` of `{}`'s checker: {error}", problem.slug)),
        Checker::InPlace { arg } => problem
            .meta
            .signature
            .params
            .iter()
            .position(|p| &p.name == arg)
            .and_then(|i| observed.after.get(i).cloned())
            .ok_or_else(|| {
                "the reference solution's argument after the call was not reported".to_owned()
            }),
        _ => Ok(observed.output.clone()),
    }
}

/// What one execution of a job measured.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Timing {
    /// The method calls alone.
    pub runtime_ns: u64,
    pub memory_bytes: Option<u64>,
    /// The whole process.
    pub cpu_time: Option<Duration>,
    pub wall_time: Duration,
}

impl Timing {
    fn cost(&self) -> Cost {
        Cost {
            runtime_ns: self.runtime_ns,
            memory_bytes: self.memory_bytes,
        }
    }
}

/// The reference solution a Submit is compared with: the job that runs it, and its first run.
struct Beside<'a> {
    job: Job,
    first: Timing,
    limits: &'a pack::Limits,
}

/// Why an execution gave no [`Timing`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) enum Untimed {
    Cancelled,
    Failed(String),
}

/// The sandbox's limits for a run of `cases` cases.
fn sandbox_limits(limits: &Limits, cases: usize) -> sandbox::Limits {
    sandbox::Limits {
        memory: limits.memory.max(MEMORY_FLOOR),
        cpu_time: limits.cpu_time,
        wall_time: limits.wall_time,
        output: output_limit(cases),
        ..sandbox::Limits::default()
    }
}

/// How much of file descriptor 3 (and of stdout and stderr) a run keeps: room for every case to
/// print its 64 KiB of stdout and of stderr, JSON escapes and a traceback included, plus outputs;
/// at least 16 MiB, at most 256 MiB. Past it the results are cut and the run is a runtime error.
pub fn output_limit(cases: usize) -> usize {
    const PER_CASE: usize = 1 << 20;
    cases
        .saturating_mul(PER_CASE)
        .saturating_add(8 << 20)
        .clamp(16 << 20, 256 << 20)
}

/// A run of the judge's own code (the reference solution, `check.py`) that wrote no result and
/// ended the way a broken installation does: bubblewrap could not start the program, or `env`
/// could not run it; it words the failure. The solution's own run is never read this way, since
/// its code can end like that on purpose: there the empty harness is asked
/// ([`Judge::installation_works`]).
fn broken(outcome: &Outcome) -> Option<String> {
    if !outcome.results.bytes.is_empty() {
        return None;
    }
    let stderr = String::from_utf8_lossy(&outcome.stderr.bytes);
    let said = stderr.trim();
    match outcome.ending {
        Ending::Exited(1) if stderr.lines().any(|line| line.starts_with("bwrap: ")) => Some(
            format!("the sandbox could not start the bundled Python: {said}"),
        ),
        Ending::Exited(code @ (126 | 127)) => Some(format!(
            "the bundled Python could not be started (exit code {code}): {said}"
        )),
        _ => None,
    }
}

/// How a process ended, in words.
fn describe(ending: Ending) -> String {
    match ending {
        Ending::Exited(code) => format!("exit code {code}"),
        Ending::Signaled(signal) => format!("signal {signal}"),
        Ending::MemoryLimit => "memory limit".to_owned(),
        Ending::TimeLimit(sandbox::Clock::Cpu) => "CPU time limit".to_owned(),
        Ending::TimeLimit(sandbox::Clock::Wall) => "wall-clock time limit".to_owned(),
        Ending::Stopped => "stopped".to_owned(),
    }
}

/// A stream as text, cut at [`PROCESS_OUTPUT_KEPT`].
fn text(output: &sandbox::Output) -> String {
    let bytes = &output.bytes[..output.bytes.len().min(PROCESS_OUTPUT_KEPT)];
    let mut text = String::from_utf8_lossy(bytes).into_owned();
    if output.truncated || output.bytes.len() > PROCESS_OUTPUT_KEPT {
        text.push_str("\n… (cut)");
    }
    text
}

/// Splits file descriptor 3 into lines as its bytes arrive.
#[derive(Debug, Default)]
struct Lines {
    /// Bytes not yet ending in a newline.
    rest: Vec<u8>,
    /// Bytes pushed in all.
    seen: usize,
}

impl Lines {
    /// Takes more bytes; returns the lines they complete, without their newlines. Only the new
    /// bytes are searched, so a line arriving in many chunks costs time in its length, not in
    /// its length times its chunks.
    fn push(&mut self, bytes: &[u8]) -> Vec<Vec<u8>> {
        self.seen += bytes.len();
        let before = self.rest.len();
        self.rest.extend_from_slice(bytes);
        let Some(last) = bytes
            .iter()
            .rposition(|&b| b == b'\n')
            .map(|at| before + at)
        else {
            return Vec::new();
        };
        let tail = self.rest.split_off(last + 1);
        let complete = std::mem::replace(&mut self.rest, tail);
        complete[..last]
            .split(|&b| b == b'\n')
            .map(<[u8]>::to_vec)
            .collect()
    }

    /// Counts bytes that will not be judged, keeping none of them.
    fn skip(&mut self, bytes: &[u8]) {
        self.seen += bytes.len();
        self.rest.clear();
    }
}

/// What judging a line needs.
struct Judging<'a> {
    problem: &'a Problem,
    cases: &'a [Prepared],
    runner: &'a (dyn CheckRunner + Sync),
}

impl Judging<'_> {
    /// One line of file descriptor 3 as the machine's input, its case judged.
    fn input(&self, line: &[u8]) -> Input {
        match Line::parse(line) {
            Err(why) => Input::Protocol(why),
            Ok(Line::Run(error)) => Input::Run(error),
            Ok(Line::Case(result)) => match self.cases.get(result.case) {
                Some(prepared) => Input::Case(self.judge(prepared, result)),
                None => Input::Protocol(format!(
                    "case {} is not one of the {} cases",
                    result.case,
                    self.cases.len()
                )),
            },
        }
    }

    fn judge(&self, prepared: &Prepared, result: CaseResult) -> Judged {
        let CaseResult {
            case,
            outcome,
            time_ns,
            stdout,
            stdout_truncated,
            stderr,
            stderr_truncated,
        } = result;
        let meta = &self.problem.meta;
        let (verdict, output, message) = match outcome {
            harness::Outcome::Exception(error) => {
                let verdict = if error.type_name == "MemoryError" {
                    Verdict::MemoryLimit
                } else {
                    Verdict::RuntimeError
                };
                (verdict, None, Some(exception_message(&error)))
            }
            harness::Outcome::Ok {
                output,
                after,
                rejected,
            } => {
                let after = after.unwrap_or_default();
                let shown = match &meta.checker {
                    Checker::InPlace { arg } => meta
                        .signature
                        .params
                        .iter()
                        .position(|p| &p.name == arg)
                        .and_then(|i| after.get(i).cloned()),
                    _ => Some(output.clone()),
                };
                let judged = match (&prepared.missing, rejected) {
                    (Some(why), _) => Err(why.clone()),
                    // The harness's own verdict: a copy that is not one, a node not of its tree.
                    (None, Some(why)) => Ok(check::Verdict::Fail(why)),
                    (None, None) => check::check(
                        self.problem,
                        &prepared.case,
                        Observed {
                            output: &output,
                            after: &after,
                        },
                        self.runner,
                    )
                    .map_err(|error| error.to_string()),
                };
                match judged {
                    Ok(check::Verdict::Pass) => (Verdict::Accepted, shown, None),
                    Ok(check::Verdict::Fail(why)) => (Verdict::WrongAnswer, shown, Some(why)),
                    Err(why) => (Verdict::InternalError, shown, Some(why)),
                }
            }
        };
        let mark = |mut text: String, cut: bool| {
            if cut {
                text.push_str("\n… (cut at 64 KiB)");
            }
            text
        };
        Judged {
            index: case,
            verdict,
            time_ns,
            output,
            message,
            stdout: mark(stdout, stdout_truncated),
            stderr: mark(stderr, stderr_truncated),
        }
    }
}

/// Runs `check.py` in the sandbox, on the run's cores, stopped by a cancel.
struct SandboxRunner<'a> {
    judge: &'a Judge,
    cores: &'a [usize],
    cancel: &'a dyn Cancel,
}

impl CheckRunner for SandboxRunner<'_> {
    fn run(&self, job: &CheckJob) -> io::Result<CheckRun> {
        let runtime = &self.judge.runtime;
        let mut sandboxed = Job::new(runtime.python())
            .read_only(runtime.root())
            .args(job.args.iter().copied())
            .stdin(job.stdin.clone())
            .limits(check_limits())
            .cores(self.cores.to_vec());
        for (name, contents) in &job.files {
            sandboxed = sandboxed.file(BoxFile::new(*name, contents.clone())?);
        }
        let stop = || self.cancel.is_cancelled();
        let hooks = Hooks {
            stop: Some(&stop),
            results: None,
        };
        let outcome = self.judge.sandbox.run_with(&sandboxed, hooks)?;
        if let Some(why) = broken(&outcome) {
            return Err(io::Error::other(why));
        }
        Ok(CheckRun {
            exit: match outcome.ending {
                Ending::Exited(0) => Ok(()),
                other => Err(describe(other)),
            },
            results: outcome.results.bytes,
        })
    }
}
