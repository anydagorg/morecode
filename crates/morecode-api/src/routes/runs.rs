//! Run and Submit: queue a run, follow its events, cancel it.

use std::convert::Infallible;
use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::sse::{Event, KeepAlive, Sse};
use futures_util::stream::{self, Stream};
use morecode_core::progress;
use morecode_core::scheduler::JobId;
use morecode_core::store::MAX_SOLVE_TIME_SECONDS;
use morecode_judge::pipeline::{MEMORY_FLOOR, Mode, TestCase};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiJson, ApiPath, Failures};
use crate::events::RunEvent;
use crate::runs::{Run, Work};
use crate::state::{App, AppState};

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewRun {
    slug: String,
    /// The Python code to run.
    code: String,
    /// The workspace timer's elapsed seconds. Kept only for an accepted Submit; ignored for a
    /// Run.
    elapsed_seconds: Option<u64>,
}

/// A custom case left out because it no longer fits the problem.
#[derive(Serialize, ToSchema)]
pub(crate) struct SkippedCase {
    id: i64,
    reason: String,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct QueuedRun {
    /// Follow it at `/api/runs/{id}/events`; cancel it with `DELETE /api/runs/{id}`.
    id: u64,
    /// How many cases it runs.
    total: usize,
    skipped: Vec<SkippedCase>,
}

fn queue(app: &App, new: NewRun, mode: Mode) -> Result<QueuedRun, ApiError> {
    // From the cases it reads to the job it queues, all before or all after a reset or a restore.
    let _queueing = app.queueing();
    if new
        .elapsed_seconds
        .is_some_and(|seconds| seconds > MAX_SOLVE_TIME_SECONDS)
    {
        return Err(ApiError::refused(
            "invalid_body",
            format!("`elapsed_seconds` must be at most {MAX_SOLVE_TIME_SECONDS} seconds (a week)"),
        ));
    }
    let problem = app
        .catalog()
        .problem(&new.slug)?
        .ok_or_else(|| ApiError::unknown_problem(&new.slug))?;
    let mut skipped = Vec::new();
    let (cases, names): (Vec<TestCase>, Vec<String>) = match mode {
        Mode::Run => {
            let run = app.store(|store| progress::run_cases(store, &problem))?;
            skipped = run
                .skipped
                .into_iter()
                .map(|case| SkippedCase {
                    id: case.id,
                    reason: case.reason,
                })
                .collect();
            run.cases
                .into_iter()
                .map(|case| {
                    let name = case.source.name();
                    let case = TestCase {
                        args: case.args,
                        expected: case.expected,
                    };
                    (case, name)
                })
                .unzip()
        }
        Mode::Submit => (1u32..)
            .zip(&problem.cases)
            .map(|(number, case)| {
                (
                    TestCase::from(case),
                    progress::CaseSource::Pack(number).name(),
                )
            })
            .unzip(),
    };
    if cases.is_empty() {
        return Err(ApiError::refused(
            "no_cases",
            format!("`{}` has no case to run", problem.slug),
        ));
    }
    let total = cases.len();
    // The judge never gives a run less than its floor, so that is what it needs.
    let memory_mb = u64::from(problem.meta.limits.memory_mb).max(MEMORY_FLOOR >> 20);
    let work = Work {
        judge: Arc::clone(&app.judge),
        stores: Arc::clone(&app.stores),
        problem,
        code: new.code,
        mode,
        cases,
        names,
        elapsed_seconds: new.elapsed_seconds,
        pin: app.scheduler.machine().pins_runs(),
    };
    let id = app.runs.submit(&app.scheduler, memory_mb, work)?;
    Ok(QueuedRun {
        id: id.get(),
        total,
        skipped,
    })
}

#[utoipa::path(
    post, path = "/api/runs", operation_id = "createRun", tag = "runs",
    summary = "Run code against the examples and your own cases",
    request_body = NewRun,
    responses((status = 202, description = "Queued", body = QueuedRun), Failures),
)]
pub(crate) async fn run(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewRun>,
) -> Result<(StatusCode, Json<QueuedRun>), ApiError> {
    let queued = state.blocking(|app| queue(app, new, Mode::Run)).await?;
    Ok((StatusCode::ACCEPTED, Json(queued)))
}

#[utoipa::path(
    post, path = "/api/submissions", operation_id = "createSubmission", tag = "runs",
    summary = "Submit a solution against every case",
    request_body = NewRun,
    responses((status = 202, description = "Queued", body = QueuedRun), Failures),
)]
pub(crate) async fn submit(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewRun>,
) -> Result<(StatusCode, Json<QueuedRun>), ApiError> {
    let queued = state.blocking(|app| queue(app, new, Mode::Submit)).await?;
    Ok((StatusCode::ACCEPTED, Json(queued)))
}

fn unknown_run(id: &str) -> ApiError {
    ApiError::not_found("unknown_run", format!("there is no run `{id}`"))
}

fn find(app: &App, text: &str) -> Result<(JobId, Arc<Run>), ApiError> {
    let id: JobId = text.parse().map_err(|_| unknown_run(text))?;
    let run = app.runs.get(id).ok_or_else(|| unknown_run(text))?;
    Ok((id, run))
}

#[utoipa::path(
    get, path = "/api/runs/{id}/events", operation_id = "getRunEvents", tag = "runs",
    summary = "Follow a run: server-sent events, from the first, ending with `finished`",
    params(
        ("id" = u64, Path),
        ("Last-Event-ID" = Option<usize>, Header, description = "Resume after this event"),
    ),
    responses(
        (status = 200, description = "Each event's data is a `RunEvent`", body = RunEvent,
         content_type = "text/event-stream"),
        Failures,
    ),
)]
pub(crate) async fn events(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
    headers: HeaderMap,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, ApiError> {
    let (_, run) = find(&state, &id)?;
    let from = headers
        .get("last-event-id")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<usize>().ok())
        .map_or(0, |last| last.saturating_add(1));
    let grown = run.watch();
    let stream = stream::unfold((run, grown, from), |(run, mut grown, index)| async move {
        let sent = run.event(index, &mut grown).await?;
        let event = Event::default()
            .event(sent.name)
            .id(index.to_string())
            .data(&*sent.data);
        Some((Ok(event), (run, grown, index + 1)))
    });
    Ok(Sse::new(stream).keep_alive(KeepAlive::default()))
}

#[utoipa::path(
    delete, path = "/api/runs/{id}", operation_id = "cancelRun", tag = "runs",
    summary = "Cancel a queued or running job",
    params(("id" = u64, Path)),
    responses(
        (status = 204, description = "Asked to stop; its stream ends with `finished`"),
        Failures,
    ),
)]
pub(crate) async fn cancel(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
) -> Result<StatusCode, ApiError> {
    let (job, _) = find(&state, &id)?;
    if state.scheduler.cancel(job) {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::new(
            StatusCode::CONFLICT,
            "run_finished",
            format!("run {id} has already finished"),
        ))
    }
}
