//! What a run's event stream sends. These mirror the judge's events, so that the OpenAPI document
//! describes exactly what is on the wire; the conversions name every field, so a field the judge
//! gains does not compile until it is added here.

use morecode_judge::pipeline::{CaseReport, Summary, Verdict as Judged};
use serde::Serialize;
use serde_json::Value as Json;
use utoipa::ToSchema;

/// How a run, or one case of it, ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum Verdict {
    Accepted,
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
    /// The method call alone.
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

/// The end of a run: the last event of its stream.
#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct FinishedEvent {
    pub verdict: Verdict,
    pub passed: u32,
    pub total: u32,
    /// The sum of the cases' call times.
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
    /// The runtime over the reference solution's on this machine (1.2 is "1.2× the reference");
    /// only an accepted Submit has one.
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
            // Only the reference ratio uses it.
            fastest_runtime_ns: _,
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
            ref_ratio: None,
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
            ref_ratio: None,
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
    Case(CaseEvent),
    Finished(FinishedEvent),
}

impl RunEvent {
    pub(crate) fn name(&self) -> &'static str {
        match self {
            Self::Queued { .. } => "queued",
            Self::Started { .. } => "started",
            Self::Case(_) => "case",
            Self::Finished(_) => "finished",
        }
    }
}
