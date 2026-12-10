//! The state machine of one run: what came back, in the order it came, turned into events.
//!
//! It runs no process and reads no pipe. The pipeline feeds it [`Input`]s as the run goes (each
//! case as its line is judged, then how the process ended) and sends on the [`Event`]s it
//! returns. Whatever the inputs and their order, the events start with one `Started`, carry the
//! cases in order from 0, and end with exactly one `Finished`, after which nothing more comes.
//! `docs/architecture/judge.md` ("Pipeline") draws it.

use serde_json::Value as Json;

use super::{CaseReport, Event, Mode, Summary, Verdict};
use crate::harness::RunError;
use crate::pack::Case;
use crate::sandbox::Clock;

/// One case as the run uses it: its arguments and the expected value, which may have come from
/// the reference solution.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Prepared {
    /// The arguments, and the expected value (`null` when there is none).
    pub(crate) case: Case,
    /// Why there is no expected value, when there is none: the case cannot be judged.
    pub(crate) missing: Option<String>,
}

/// A case whose line came back and was judged.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Judged {
    pub(crate) index: usize,
    pub(crate) verdict: Verdict,
    pub(crate) time_ns: u64,
    pub(crate) output: Option<Json>,
    pub(crate) message: Option<String>,
    pub(crate) stdout: String,
    pub(crate) stderr: String,
}

/// How the process ended, as the machine needs it.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum End {
    /// It exited with this code: 0 is the harness's own end, 70 a harness failure.
    Exited(i32),
    /// A signal killed it.
    Signaled(i32),
    TimeLimit(Clock),
    MemoryLimit,
    /// The pipeline had it killed, though nothing had been decided and nobody cancelled.
    Stopped,
    /// It could not run at all: the sandbox failed, or the installation is broken.
    Broken(String),
}

/// The end of the run, with what the process left besides its results.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Ended {
    pub(crate) how: End,
    /// Peak memory less the empty harness's, in bytes; `None` without the cgroup layer.
    pub(crate) memory: Option<u64>,
    /// File descriptor 3 went past the output limit, so the lines after it were lost.
    pub(crate) truncated: bool,
    pub(crate) stdout: String,
    pub(crate) stderr: String,
}

impl Ended {
    pub(crate) fn new(how: End) -> Self {
        Self {
            how,
            memory: None,
            truncated: false,
            stdout: String::new(),
            stderr: String::new(),
        }
    }
}

/// What the machine is told.
#[derive(Debug, Clone, PartialEq)]
pub(crate) enum Input {
    /// The run begins.
    Start,
    /// A case line, judged.
    Case(Judged),
    /// The line about the whole run: the solution did not compile or load.
    Run(RunError),
    /// File descriptor 3 held something the harness does not write.
    Protocol(String),
    /// The caller cancelled.
    Cancel,
    /// The process ended.
    End(Ended),
}

#[derive(Debug, Clone, PartialEq)]
enum Phase {
    /// Nothing sent yet.
    Ready,
    /// `Started` sent; cases arrive.
    Running,
    /// The verdict is known before the process has ended: Submit's first failure, or results
    /// that cannot be read. Later lines are ignored; the run is stopped and `End` finishes it.
    Decided {
        verdict: Verdict,
        error: Option<String>,
        case: Option<usize>,
    },
    /// `Finished` sent: nothing more.
    Finished,
}

/// One run's state. See the module's documentation.
#[derive(Debug)]
pub(crate) struct Machine<'a> {
    mode: Mode,
    cases: &'a [Prepared],
    phase: Phase,
    /// The index of the next case line due.
    next: usize,
    passed: u32,
    runtime_ns: Option<u64>,
    /// The first case that did not pass, and how.
    first_failure: Option<(usize, Verdict)>,
    run_error: Option<RunError>,
}

impl<'a> Machine<'a> {
    pub(crate) fn new(mode: Mode, cases: &'a [Prepared]) -> Self {
        Self {
            mode,
            cases,
            phase: Phase::Ready,
            next: 0,
            passed: 0,
            runtime_ns: None,
            first_failure: None,
            run_error: None,
        }
    }

    /// Whether the run should be stopped now: its verdict is known.
    pub(crate) fn wants_stop(&self) -> bool {
        matches!(self.phase, Phase::Decided { .. })
    }

    /// Whether the verdict is known, finished or not.
    pub(crate) fn decided(&self) -> bool {
        matches!(self.phase, Phase::Decided { .. } | Phase::Finished)
    }

    pub(crate) fn is_finished(&self) -> bool {
        self.phase == Phase::Finished
    }

    /// Takes one input; returns the events it gives, in order.
    pub(crate) fn feed(&mut self, input: Input) -> Vec<Event> {
        let mut events = Vec::new();
        if self.phase == Phase::Ready {
            self.phase = Phase::Running;
            events.push(Event::Started {
                total: self.cases.len(),
            });
        }
        match (&self.phase, input) {
            (Phase::Finished, _) | (_, Input::Start) => {}
            (Phase::Running, Input::Case(judged)) => self.case(judged, &mut events),
            (Phase::Running, Input::Run(error)) => {
                if self.next > 0 || self.run_error.is_some() {
                    self.decide(
                        Verdict::InternalError,
                        "the harness reported on the whole run after it had begun",
                    );
                } else {
                    self.run_error = Some(error);
                }
            }
            (Phase::Running, Input::Protocol(why)) => self.decide(
                Verdict::InternalError,
                &format!("the harness's results are unreadable: {why}"),
            ),
            (Phase::Decided { .. }, Input::Case(_) | Input::Run(_) | Input::Protocol(_)) => {}
            (Phase::Running, Input::Cancel) => {
                events.push(self.finish(Verdict::Cancelled, None, None, None));
            }
            (Phase::Decided { .. }, Input::Cancel) => {
                // The verdict was known before the cancel came: it stands.
                events.push(self.finish_decided(None));
            }
            (Phase::Decided { .. }, Input::End(ended)) => {
                events.push(self.finish_decided(Some(ended)));
            }
            (Phase::Running, Input::End(ended)) => self.end(ended, &mut events),
            (Phase::Ready, _) => unreachable!("the machine left Ready above"),
        }
        events
    }

    fn decide(&mut self, verdict: Verdict, error: &str) {
        self.phase = Phase::Decided {
            verdict,
            error: Some(error.to_owned()),
            case: None,
        };
    }

    fn case(&mut self, judged: Judged, events: &mut Vec<Event>) {
        if self.run_error.is_some() {
            return self.decide(
                Verdict::InternalError,
                "the harness reported a case after a line about the whole run",
            );
        }
        if judged.index != self.next || judged.index >= self.cases.len() {
            return self.decide(
                Verdict::InternalError,
                &format!(
                    "the harness reported case {} where case {} of {} was due",
                    judged.index,
                    self.next,
                    self.cases.len()
                ),
            );
        }
        self.next += 1;
        self.runtime_ns = Some(self.runtime_ns.unwrap_or(0).saturating_add(judged.time_ns));
        let verdict = judged.verdict;
        events.push(Event::Case(self.report(
            judged.index,
            verdict,
            Some(judged.time_ns),
            judged.output,
            judged.message,
            judged.stdout,
            judged.stderr,
        )));
        if verdict == Verdict::Accepted {
            self.passed += 1;
            return;
        }
        self.first_failure.get_or_insert((judged.index, verdict));
        if self.mode == Mode::Submit {
            self.phase = Phase::Decided {
                verdict,
                error: None,
                case: Some(judged.index),
            };
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn report(
        &self,
        index: usize,
        verdict: Verdict,
        time_ns: Option<u64>,
        output: Option<Json>,
        message: Option<String>,
        stdout: String,
        stderr: String,
    ) -> CaseReport {
        let case = &self.cases[index];
        CaseReport {
            index,
            verdict,
            time_ns,
            input: case.case.args.clone(),
            expected: case.missing.is_none().then(|| case.case.expected.clone()),
            output,
            message,
            stdout,
            stderr,
        }
    }

    fn end(&mut self, ended: Ended, events: &mut Vec<Event>) {
        let syntax = |error: &RunError| match error {
            RunError::SyntaxError(syntax) => Some(syntax.clone()),
            RunError::LoadError(_) => None,
        };
        match &ended.how {
            End::Broken(why) => {
                let why = why.clone();
                events.push(self.finish(Verdict::InternalError, Some(why), None, Some(ended)));
                return;
            }
            End::Stopped => {
                let why = "the run was stopped, but nothing had decided its verdict".to_owned();
                events.push(self.finish(Verdict::InternalError, Some(why), None, Some(ended)));
                return;
            }
            _ => {}
        }
        if let Some(error) = self.run_error.take() {
            let verdict = match &error {
                RunError::SyntaxError(_) => Verdict::SyntaxError,
                RunError::LoadError(_) => Verdict::RuntimeError,
            };
            let message = run_error_message(&error);
            let syntax = syntax(&error);
            events.push(self.finish_with(verdict, Some(message), None, syntax, Some(ended)));
            return;
        }
        let total = self.cases.len();
        let stopped = match ended.how {
            End::TimeLimit(Clock::Cpu) => Some((
                Verdict::TimeLimit,
                "the run passed its CPU time limit".to_owned(),
            )),
            End::TimeLimit(Clock::Wall) => Some((
                Verdict::TimeLimit,
                "the run passed its wall-clock time limit".to_owned(),
            )),
            End::MemoryLimit => Some((
                Verdict::MemoryLimit,
                "the run passed its memory limit".to_owned(),
            )),
            End::Exited(0) if ended.truncated => Some((
                Verdict::RuntimeError,
                "the results passed the output limit".to_owned(),
            )),
            End::Exited(0) if self.next >= total => None,
            End::Exited(0) => Some((
                Verdict::RuntimeError,
                "the process ended before every case had run".to_owned(),
            )),
            End::Exited(70) => Some((
                Verdict::InternalError,
                format!("the harness failed: {}", tail(&ended.stderr)),
            )),
            End::Exited(code) => Some((
                Verdict::RuntimeError,
                format!("the process exited with code {code}"),
            )),
            End::Signaled(signal) => Some((
                Verdict::RuntimeError,
                format!(
                    "the process was killed by signal {signal}{}",
                    signal_name(signal)
                ),
            )),
            End::Stopped | End::Broken(_) => unreachable!("handled above"),
        };
        let Some((verdict, message)) = stopped else {
            let (case, verdict) = match self.first_failure {
                Some((case, verdict)) => (Some(case), verdict),
                None => (None, Verdict::Accepted),
            };
            events.push(self.finish(verdict, None, case, Some(ended)));
            return;
        };
        let mut case = None;
        if self.next < total {
            let index = self.next;
            self.next += 1;
            self.first_failure.get_or_insert((index, verdict));
            case = Some(index);
            events.push(Event::Case(self.report(
                index,
                verdict,
                None,
                None,
                Some(message.clone()),
                String::new(),
                String::new(),
            )));
        }
        events.push(self.finish(verdict, Some(message), case, Some(ended)));
    }

    fn finish_decided(&mut self, ended: Option<Ended>) -> Event {
        let Phase::Decided {
            verdict,
            error,
            case,
        } = self.phase.clone()
        else {
            unreachable!("only a decided run finishes as decided");
        };
        self.finish(verdict, error, case, ended)
    }

    fn finish(
        &mut self,
        verdict: Verdict,
        error: Option<String>,
        failed_case: Option<usize>,
        ended: Option<Ended>,
    ) -> Event {
        self.finish_with(verdict, error, failed_case, None, ended)
    }

    fn finish_with(
        &mut self,
        verdict: Verdict,
        error: Option<String>,
        failed_case: Option<usize>,
        syntax_error: Option<crate::harness::SyntaxError>,
        ended: Option<Ended>,
    ) -> Event {
        self.phase = Phase::Finished;
        let (memory_bytes, stdout, stderr) = match ended {
            Some(ended) => (ended.memory, ended.stdout, ended.stderr),
            None => (None, String::new(), String::new()),
        };
        Event::Finished(Summary {
            verdict,
            passed: self.passed,
            total: u32::try_from(self.cases.len()).unwrap_or(u32::MAX),
            runtime_ns: self.runtime_ns,
            memory_bytes,
            failed_case,
            error,
            syntax_error,
            stdout,
            stderr,
        })
    }
}

/// A line about the whole run, in words.
pub(crate) fn run_error_message(error: &RunError) -> String {
    match error {
        RunError::SyntaxError(e) => syntax_message(e),
        RunError::LoadError(e) => exception_message(e),
    }
}

/// `SyntaxError: '(' was never closed (line 3, column 16)`.
fn syntax_message(error: &crate::harness::SyntaxError) -> String {
    let place = match (error.line, error.column) {
        (Some(line), Some(column)) => format!(" (line {line}, column {column})"),
        (Some(line), None) => format!(" (line {line})"),
        _ => String::new(),
    };
    format!("{}: {}{place}", error.type_name, error.message)
}

/// The traceback, or `Type: message` when there is none.
pub(crate) fn exception_message(error: &crate::harness::UserException) -> String {
    if error.traceback.trim().is_empty() {
        format!("{}: {}", error.type_name, error.message)
    } else {
        error.traceback.clone()
    }
}

/// The last lines of a stream, for a message.
fn tail(text: &str) -> String {
    const KEPT: usize = 2000;
    let text = text.trim_end();
    match text.char_indices().rev().nth(KEPT) {
        Some((at, _)) => format!("…{}", &text[at..]),
        None if text.is_empty() => "it wrote nothing on stderr".to_owned(),
        None => text.to_owned(),
    }
}

fn signal_name(signal: i32) -> &'static str {
    match signal {
        libc::SIGSEGV => " (SIGSEGV, a crash)",
        libc::SIGABRT => " (SIGABRT, an abort)",
        libc::SIGKILL => " (SIGKILL)",
        libc::SIGBUS => " (SIGBUS, a crash)",
        libc::SIGFPE => " (SIGFPE)",
        libc::SIGILL => " (SIGILL)",
        libc::SIGXFSZ => " (SIGXFSZ, a file over the size limit)",
        libc::SIGTERM => " (SIGTERM)",
        _ => "",
    }
}
