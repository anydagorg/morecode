//! What a run's event stream sends. These mirror the judge's events, so that the OpenAPI document
//! describes exactly what is on the wire; the conversions name every field, so a field the judge
//! gains does not compile until it is added here.

use morecode_judge::comparison::Comparison as Compared;
use morecode_judge::pipeline::{CaseReport, Step as Reached, Summary, Verdict as Judged};
use serde::Serialize;
use serde_json::Value as Json;
use utoipa::ToSchema;

/// How a run, or one case of it, ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    Accepted,
    /// Every case passed, but it took far more CPU time than the reference solution.
    TooSlow,
    /// Every case passed, but it used far more memory than the reference solution.
    TooMuchMemory,
    /// Every case passed, but it cost far more of both.
    TooSlowAndTooMuchMemory,
    WrongAnswer,
    TimeLimit,
    MemoryLimit,
    RuntimeError,
    SyntaxError,
    Cancelled,
    InternalError,
}

impl From<Judged> for Verdict {
    fn from(verdict: Judged) -> Self {
        match verdict {
            Judged::Accepted => Self::Accepted,
            Judged::TooSlow => Self::TooSlow,
            Judged::TooMuchMemory => Self::TooMuchMemory,
            Judged::TooSlowAndTooMuchMemory => Self::TooSlowAndTooMuchMemory,
            Judged::WrongAnswer => Self::WrongAnswer,
            Judged::TimeLimit => Self::TimeLimit,
            Judged::MemoryLimit => Self::MemoryLimit,
            Judged::RuntimeError => Self::RuntimeError,
            Judged::SyntaxError => Self::SyntaxError,
            Judged::Cancelled => Self::Cancelled,
            Judged::InternalError => Self::InternalError,
        }
    }
}

/// Where the code does not compile.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct SyntaxError {
    /// `SyntaxError`, `IndentationError`, `TabError`, …
    #[serde(rename = "type")]
    pub type_name: String,
    /// From 1.
    #[schema(required = true)]
    pub line: Option<u32>,
    /// From 1, in characters.
    #[schema(required = true)]
    pub column: Option<u32>,
    pub message: String,
    /// The offending line of source.
    #[schema(required = true)]
    pub text: Option<String>,
}

/// One case, judged.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CaseEvent {
    /// The case's position in the run, from 0.
    pub index: usize,
    /// Which case it is: `pack:3` or `custom:7`.
    pub name: String,
    pub verdict: Verdict,
    /// The CPU time of the method call alone.
    #[schema(required = true)]
    pub time_ns: Option<u64>,
    /// One value per parameter.
    pub input: Vec<Json>,
    #[schema(required = true)]
    pub expected: Option<Json>,
    /// What came back; a cut-off string when `output_truncated`.
    #[schema(required = true)]
    pub output: Option<Json>,
    pub output_truncated: bool,
    /// Why it did not pass.
    #[schema(required = true)]
    pub message: Option<String>,
    pub stdout: String,
    pub stderr: String,
}

impl CaseEvent {
    pub(crate) fn new(report: CaseReport, name: String) -> Self {
        let CaseReport {
            index,
            verdict,
            time_ns,
            input,
            expected,
            output,
            output_truncated,
            message,
            stdout,
            stderr,
        } = report;
        Self {
            index,
            name,
            verdict: verdict.into(),
            time_ns,
            input,
            expected,
            output,
            output_truncated,
            message,
            stdout,
            stderr,
        }
    }
}

/// A correct solution next to the problem's reference solution, run on the same cases beside it.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct Comparison {
    /// The reference's `runtime_ns`.
    pub reference_runtime_ns: u64,
    /// The reference's `memory_bytes`; `null` where the sandbox cannot measure memory.
    #[schema(required = true)]
    pub reference_memory_bytes: Option<u64>,
    /// The solution's CPU time over the reference's (1.2 is "1.2× the reference").
    pub ratio: f64,
    /// The ratio past which a solution is too slow.
    pub time_factor: f64,
    /// How much more memory than the reference is too much.
    pub extra_memory_bytes: u64,
    pub too_slow: bool,
    pub too_much_memory: bool,
    /// Fast enough, but there is probably a faster approach.
    pub faster_approach: bool,
    /// The time limit stopped the solution: `ratio` is what it had reached by then, and whether
    /// it is correct is not known.
    pub stopped: bool,
}

/// The ratio worth keeping: that of a solution that finished.
pub(crate) fn known_ratio(compared: &Compared) -> Option<f64> {
    (!compared.stopped).then_some(compared.ratio)
}

impl From<Compared> for Comparison {
    fn from(compared: Compared) -> Self {
        let Compared {
            reference_runtime_ns,
            reference_memory_bytes,
            ratio,
            time_factor,
            extra_memory_bytes,
            too_slow,
            too_much_memory,
            faster_approach,
            stopped,
        } = compared;
        Self {
            reference_runtime_ns,
            reference_memory_bytes,
            ratio,
            time_factor,
            extra_memory_bytes,
            too_slow,
            too_much_memory,
            faster_approach,
            stopped,
        }
    }
}

/// The end of a run: the last event of its stream.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct FinishedEvent {
    pub verdict: Verdict,
    pub passed: u32,
    pub total: u32,
    /// The CPU time of the cases' calls, summed.
    #[schema(required = true)]
    pub runtime_ns: Option<u64>,
    #[schema(required = true)]
    pub memory_bytes: Option<u64>,
    #[schema(required = true)]
    pub cpu_time_ns: Option<u64>,
    #[schema(required = true)]
    pub wall_time_ns: Option<u64>,
    /// The case the verdict comes from.
    #[schema(required = true)]
    pub failed_case: Option<usize>,
    /// Why, when no case says it.
    #[schema(required = true)]
    pub error: Option<String>,
    #[schema(required = true)]
    pub syntax_error: Option<SyntaxError>,
    /// What the code printed outside the cases.
    pub stdout: String,
    pub stderr: String,
    /// The id this run is kept under in the history; `null` for a run that is not kept (it was
    /// cancelled, or MoreCode itself failed to run it).
    #[schema(required = true)]
    pub submission: Option<i64>,
    /// Why a run that should be in the history is not.
    #[schema(required = true)]
    pub record_error: Option<String>,
    /// How the solution compares with the reference; only a Submit that passed every case, or that
    /// the time limit stopped, has one.
    #[schema(required = true)]
    pub comparison: Option<Comparison>,
    /// `comparison.ratio` of a solution that was not stopped, as the history keeps it.
    #[schema(required = true)]
    pub ref_ratio: Option<f64>,
}

impl FinishedEvent {
    pub(crate) fn new(summary: Summary) -> Self {
        let Summary {
            verdict,
            passed,
            total,
            runtime_ns,
            comparison,
            // For the server's log.
            not_compared: _,
            memory_bytes,
            cpu_time_ns,
            wall_time_ns,
            failed_case,
            error,
            syntax_error,
            stdout,
            stderr,
        } = summary;
        Self {
            verdict: verdict.into(),
            passed,
            total,
            runtime_ns,
            memory_bytes,
            cpu_time_ns,
            wall_time_ns,
            failed_case,
            error,
            syntax_error: syntax_error.map(|at| SyntaxError {
                type_name: at.type_name,
                line: at.line,
                column: at.column,
                message: at.message,
                text: at.text,
            }),
            stdout,
            stderr,
            submission: None,
            record_error: None,
            ref_ratio: comparison.as_ref().and_then(known_ratio),
            comparison: comparison.map(Comparison::from),
        }
    }

    /// The end of a run the judge never finished.
    pub(crate) fn without_judging(verdict: Verdict, total: usize, error: String) -> Self {
        Self {
            verdict,
            passed: 0,
            total: u32::try_from(total).unwrap_or(u32::MAX),
            runtime_ns: None,
            memory_bytes: None,
            cpu_time_ns: None,
            wall_time_ns: None,
            failed_case: None,
            error: Some(error),
            syntax_error: None,
            stdout: String::new(),
            stderr: String::new(),
            submission: None,
            record_error: None,
            comparison: None,
            ref_ratio: None,
        }
    }
}

/// What a Submit is doing, in this order; one that fails ends at the step it reached.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum RunStep {
    /// The reference solution runs.
    Reference,
    /// The solution runs: its cases follow.
    Solution,
    /// Every case passed; the two are timed again, in turns.
    Comparing,
}

impl From<Reached> for RunStep {
    fn from(step: Reached) -> Self {
        match step {
            Reached::Reference => Self::Reference,
            Reached::Solution => Self::Solution,
            Reached::Comparing => Self::Comparing,
        }
    }
}

/// One event of a run's stream. The SSE event's name is the value of `event`.
#[derive(Debug, Clone, Serialize, ToSchema)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum RunEvent {
    /// Waiting for a worker; `position` 0 is next.
    Queued {
        position: usize,
    },
    /// The run has begun; `total` cases are to run.
    Started {
        total: usize,
    },
    /// A Submit goes on to its next step.
    Step {
        step: RunStep,
    },
    Case(CaseEvent),
    Finished(FinishedEvent),
}

impl RunEvent {
    pub(crate) fn name(&self) -> &'static str {
        match self {
            Self::Queued { .. } => "queued",
            Self::Started { .. } => "started",
            Self::Step { .. } => "step",
            Self::Case(_) => "case",
            Self::Finished(_) => "finished",
        }
    }
}
