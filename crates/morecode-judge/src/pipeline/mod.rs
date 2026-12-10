//! The Run and Submit pipeline: code in, a verdict and per-case results out.
//!
//! [`Judge::run`] prepares a fresh box with the harness, `solution.py` and the cases, runs the
//! bundled Python in the [sandbox](crate::sandbox), judges each case as its line arrives on file
//! descriptor 3, and sends [`Event`]s: one `Started`, a `Case` per case in order, and exactly one
//! `Finished` with the [`Summary`]. It blocks the calling thread until the run is over, which the
//! sandbox requires (its death signal is tied to that thread).
//!
//! - **Run** ([`Mode::Run`]) judges every case it is given, wrong answers and all.
//! - **Submit** ([`Mode::Submit`]) stops at the first case that does not pass: the run is killed,
//!   and that case, with its input, output and expected value, is the last one reported.
//!
//! A case without an expected value (a custom case the user gave none) gets one from the
//! problem's reference solution, run first in the sandbox with the same limits. Time limits are
//! taken as given; calibrating them is not this module's job. The rules, the verdicts and the
//! state machine are in `docs/architecture/judge.md`, "Pipeline".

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
use crate::harness::{self, CaseResult, Harness, Line, Report, SyntaxError};
use crate::pack::{self, Checker, Problem, ReturnType, Signature};
use crate::runtime::Runtime;
use crate::sandbox::{self, BoxFile, Ending, Hooks, Job, Outcome, Sandbox};

use machine::{End, Ended, Input, Judged, Machine, Prepared, exception_message, run_error_message};

/// The memory limit is never set below this, so the harness can start: without the cgroup the
/// sandbox caps the address space at twice the limit, and the harness's 64 MiB thread stack and
/// the interpreter need about 128 MiB of it.
pub const MEMORY_FLOOR: u64 = 64 << 20;

/// What `stdout` and `stderr` keep of the process's own output (outside the cases).
const PROCESS_OUTPUT_KEPT: usize = 64 << 10;

/// The limits a `check.py` run gets. It judges one case and should be quick.
fn check_limits() -> sandbox::Limits {
    sandbox::Limits {
        memory: 256 << 20,
        cpu_time: Duration::from_secs(5),
        wall_time: Duration::from_secs(10),
        output: 1 << 20,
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
/// snake_case: `accepted`, `wrong_answer`, `time_limit`, `memory_limit`, `runtime_error`,
/// `syntax_error`, `cancelled`, `internal_error`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    /// Every case passed (for a case: it passed).
    Accepted,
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
    pub const ALL: [Verdict; 8] = [
        Verdict::Accepted,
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
            wall_time: cpu_time * 2 + Duration::from_secs(1),
            memory: u64::from(memory_mb) << 20,
        }
    }
}

/// Whether the caller wants the run to stop. Asked every few milliseconds while a process of the
/// run (the solution, the reference, `check.py`) runs, and between the steps of a run; it must be
/// cheap. The scheduler's cancel token fits as it is, or through an [`AtomicBool`] its
/// `on_cancel` callback sets.
pub trait Cancel: Sync {
    fn is_cancelled(&self) -> bool;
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
    pub limits: Limits,
}

/// What a run sends, in this order: `Started`, the cases, `Finished`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Event {
    /// The run has begun; `total` cases are to run.
    Started { total: usize },
    /// One case, judged; cases come in order from 0.
    Case(CaseReport),
    /// The run is over; nothing follows.
    Finished(Summary),
}

/// One case's result.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct CaseReport {
    /// The case's position in [`Request::cases`], from 0.
    pub index: usize,
    pub verdict: Verdict,
    /// The method call alone, in nanoseconds; `None` for a case stopped by a limit or a crash
    /// before it returned.
    pub time_ns: Option<u64>,
    /// The arguments, one JSON value per parameter.
    pub input: Vec<Json>,
    /// The expected value, given or from the reference; `None` when there is none.
    pub expected: Option<Json>,
    /// What came back: the return value, or under `in-place` the argument after the call; `None`
    /// when the call did not return.
    pub output: Option<Json>,
    /// Why it did not pass: the checker's reason, the exception with its traceback, the limit.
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
    /// The sum of the cases' call times, in nanoseconds; `None` when no case returned.
    pub runtime_ns: Option<u64>,
    /// Peak memory of the run less the empty harness's ([`Judge::baseline_memory`]), in bytes;
    /// `None` without the sandbox's cgroup layer, or for a run that ended before it was read.
    pub memory_bytes: Option<u64>,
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
    baseline: OnceLock<Option<u64>>,
}

impl Judge {
    pub fn new(sandbox: Sandbox, runtime: Runtime) -> Self {
        Self {
            sandbox,
            runtime,
            baseline: OnceLock::new(),
        }
    }

    pub fn sandbox(&self) -> &Sandbox {
        &self.sandbox
    }

    pub fn runtime(&self) -> &Runtime {
        &self.runtime
    }

    /// The peak memory of an empty run, in bytes: the harness loading a `Solution` whose one
    /// method does nothing, with no case. Measured on first use, once per `Judge`, and taken
    /// off every run's peak. `None` without the cgroup layer, which alone measures memory, or if
    /// that run failed.
    pub fn baseline_memory(&self) -> Option<u64> {
        *self.baseline.get_or_init(|| self.measure_baseline())
    }

    fn measure_baseline(&self) -> Option<u64> {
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
        let limits = sandbox::Limits {
            cpu_time: Duration::from_secs(5),
            wall_time: Duration::from_secs(10),
            ..sandbox::Limits::default()
        };
        let job = self.job(&harness, code, std::iter::empty(), limits, &[]);
        let outcome = self.sandbox.run(&job).ok()?;
        (outcome.ending == Ending::Exited(0))
            .then_some(outcome.usage.peak_memory)
            .flatten()
    }

    /// Runs `request` to its end and returns its summary, sending every event to `events` as it
    /// happens (`Finished` carries the same summary).
    ///
    /// `events` is called from this thread and, while the solution runs, from one other thread
    /// this call starts and joins; never from two at once, and always in order.
    pub fn run(
        &self,
        request: &Request<'_>,
        control: &Control<'_>,
        events: &mut (dyn FnMut(Event) + Send),
    ) -> Summary {
        let mut summary = None;
        let prepared = self.prepare(request, control);
        let mut machine = Machine::new(request.mode, &prepared);
        let mut send = |sent: Vec<Event>, summary: &mut Option<Summary>| {
            for event in sent {
                if let Event::Finished(done) = &event {
                    *summary = Some(done.clone());
                }
                events(event);
            }
        };
        send(machine.feed(Input::Start), &mut summary);
        if control.cancel.is_cancelled() {
            send(machine.feed(Input::Cancel), &mut summary);
            return summary.expect("a cancelled run is finished");
        }

        let problem = request.problem;
        let harness = Harness::for_problem(&problem.meta);
        let limits = sandbox_limits(&request.limits, prepared.len());
        let args = prepared.iter().map(|p| p.case.args.as_slice());
        let job = self.job(&harness, request.code, args, limits, control.cores);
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
                        for line in lines.push(&chunk) {
                            if machine.decided() {
                                continue;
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
                return summary.expect("an ended run is finished");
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
        let how = match broken(&outcome) {
            Some(why) => End::Broken(why),
            None => match outcome.ending {
                Ending::Exited(code) => End::Exited(code),
                Ending::Signaled(signal) => End::Signaled(signal),
                Ending::MemoryLimit => End::MemoryLimit,
                Ending::TimeLimit(clock) => End::TimeLimit(clock),
                Ending::Stopped => {
                    if control.cancel.is_cancelled() && !machine.decided() {
                        send(machine.feed(Input::Cancel), &mut summary);
                    }
                    End::Stopped
                }
            },
        };
        if !machine.is_finished() {
            let memory = outcome
                .usage
                .peak_memory
                .map(|peak| peak.saturating_sub(self.baseline_memory().unwrap_or(0)));
            let ended = Ended {
                how,
                memory,
                truncated: outcome.results.truncated,
                stdout: text(&outcome.stdout),
                stderr: text(&outcome.stderr),
            };
            send(machine.feed(Input::End(ended)), &mut summary);
        }
        summary.expect("every run ends with a summary")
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
        if matches!(problem.meta.checker, Checker::Custom) {
            fill(
                &mut prepared,
                "this problem's own checker needs one, and the reference solution cannot give it",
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
        let in_place = match &problem.meta.checker {
            Checker::InPlace { arg } => problem
                .meta
                .signature
                .params
                .iter()
                .position(|p| &p.name == arg),
            _ => None,
        };
        for (k, &i) in wanting.iter().enumerate() {
            let target = &mut prepared[i];
            match report.cases.get(k).map(|case| &case.outcome) {
                Some(harness::Outcome::Ok { output, after }) => {
                    let expected = match in_place {
                        Some(arg) => after.as_ref().and_then(|after| after.get(arg)),
                        None => Some(output),
                    };
                    match expected {
                        Some(expected) => {
                            target.case.expected = expected.clone();
                            target.missing = None;
                        }
                        None => {
                            target.missing = Some(
                                "this case has no expected value: the reference solution's \
                                 argument after the call was not reported"
                                    .to_owned(),
                            );
                        }
                    }
                }
                Some(harness::Outcome::Exception(error)) => {
                    target.missing = Some(format!(
                        "this case has no expected value: the reference solution raised {}: {}",
                        error.type_name, error.message
                    ));
                }
                None => {
                    target.missing = Some(format!(
                        "this case has no expected value: the reference solution did not finish \
                         it ({})",
                        describe(outcome.ending)
                    ));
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

/// A run that wrote no result and ended the way a broken installation does: bubblewrap could not
/// start the program, or `env` could not run it. That is the judge's failure, not the user's.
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
    /// Takes more bytes; returns the lines they complete, without their newlines.
    fn push(&mut self, bytes: &[u8]) -> Vec<Vec<u8>> {
        self.seen += bytes.len();
        self.rest.extend_from_slice(bytes);
        let Some(last) = self.rest.iter().rposition(|&b| b == b'\n') else {
            return Vec::new();
        };
        let tail = self.rest.split_off(last + 1);
        let complete = std::mem::replace(&mut self.rest, tail);
        complete[..last]
            .split(|&b| b == b'\n')
            .map(<[u8]>::to_vec)
            .collect()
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
            harness::Outcome::Ok { output, after } => {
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
                let judged = match &prepared.missing {
                    Some(why) => Err(why.clone()),
                    None => check::check(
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
