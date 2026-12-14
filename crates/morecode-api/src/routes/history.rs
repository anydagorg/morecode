//! Past Runs and Submits.

use axum::Json;
use axum::extract::State;
use morecode_core::{progress, reviews, store};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::{IntoParams, ToSchema};

use crate::error::{ApiError, ApiPath, ApiQuery, Failures};
use crate::events::Verdict;
use crate::state::{App, AppState};

/// How many are listed when `limit` is left out.
const DEFAULT_LIMIT: u32 = 100;

#[derive(Debug, Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Mode {
    Run,
    Submit,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Submission {
    id: i64,
    slug: String,
    language: String,
    mode: Mode,
    #[schema(value_type = Verdict)]
    verdict: String,
    passed: u32,
    total: u32,
    #[schema(required = true)]
    runtime_ns: Option<u64>,
    #[schema(required = true)]
    memory_kb: Option<u64>,
    /// The runtime over the reference solution's on this machine (1.2 is "1.2× the reference");
    /// only an accepted Submit has one.
    #[schema(required = true)]
    ref_ratio: Option<f64>,
    /// How long an accepted Submit took, in whole seconds; `null` for a Run, another verdict, or
    /// a submission recorded without a time.
    #[schema(required = true)]
    solve_time_seconds: Option<u64>,
    /// Why no case ran.
    #[schema(required = true)]
    error: Option<String>,
    /// Milliseconds since the Unix epoch.
    created_at: i64,
}

impl From<store::Submission> for Submission {
    fn from(of: store::Submission) -> Self {
        Self {
            id: of.id,
            slug: of.slug,
            language: of.language,
            mode: match of.mode {
                store::Mode::Run => Mode::Run,
                store::Mode::Submit => Mode::Submit,
            },
            verdict: of.verdict,
            passed: of.passed,
            total: of.total,
            runtime_ns: of.runtime_ns,
            memory_kb: of.memory_kb,
            ref_ratio: of.ref_ratio,
            solve_time_seconds: of.solve_time_seconds,
            error: of.error,
            created_at: of.created_at,
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SubmissionCase {
    /// The case's position in the run, from 0: what `case keep` takes.
    index: usize,
    /// `pack:3` or `custom:7`.
    name: String,
    #[schema(value_type = Verdict)]
    verdict: String,
    #[schema(required = true)]
    time_ns: Option<u64>,
    /// One value per parameter.
    #[schema(required = true)]
    input: Option<Value>,
    #[schema(required = true)]
    expected: Option<Value>,
    #[schema(required = true)]
    output: Option<Value>,
    #[schema(required = true)]
    stderr: Option<String>,
    /// Why it did not pass; `null` for a case that passed, or one recorded before messages were
    /// kept.
    #[schema(required = true)]
    message: Option<String>,
}

/// A stored value as JSON; text that is not JSON stays text.
fn json(text: String) -> Value {
    serde_json::from_str(&text).unwrap_or(Value::String(text))
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SubmissionDetail {
    #[serde(flatten)]
    submission: Submission,
    code: String,
    cases: Vec<SubmissionCase>,
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct History {
    /// Only this problem's.
    slug: Option<String>,
    /// The newest this many; 100 when left out.
    limit: Option<u32>,
}

/// Refuses a slug that no pack has and that has no history either: a problem that left its pack
/// keeps what it has, and a slug with neither is a mistake.
fn require_known(app: &App, slug: Option<&str>) -> Result<(), ApiError> {
    let Some(slug) = slug else { return Ok(()) };
    let recorded = app.store(|store| {
        Ok::<_, reviews::ReviewError>(
            !progress::history(store, Some(slug), Some(1))?.is_empty()
                || !reviews::not_run(store, Some(slug), Some(1))?.is_empty(),
        )
    })?;
    if recorded { Ok(()) } else { app.require(slug) }
}

#[utoipa::path(
    get, path = "/api/submissions", operation_id = "listSubmissions", tag = "history",
    summary = "List past Runs and Submits, newest first",
    params(History),
    responses((status = 200, description = "Newest first", body = Vec<Submission>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<History>,
) -> Result<Json<Vec<Submission>>, ApiError> {
    let found = state
        .blocking(move |app| {
            let limit = Some(query.limit.unwrap_or(DEFAULT_LIMIT));
            let slug = query.slug.as_deref();
            let found = app.store(|store| progress::history(store, slug, limit))?;
            if found.is_empty() {
                require_known(app, slug)?;
            }
            Ok(found)
        })
        .await?;
    Ok(Json(found.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get, path = "/api/submissions/{id}", operation_id = "getSubmission", tag = "history",
    summary = "Read one submission with its code and cases",
    params(("id" = i64, Path)),
    responses((status = 200, description = "The submission", body = SubmissionDetail), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
) -> Result<Json<SubmissionDetail>, ApiError> {
    let unknown = format!("there is no submission `{id}`");
    let unknown = move || ApiError::not_found("unknown_submission", unknown);
    let Ok(id) = id.parse::<i64>() else {
        return Err(unknown());
    };
    let detail = state
        .blocking(move |app| {
            app.store(|store| progress::submission(store, id))?
                .ok_or_else(unknown)
        })
        .await?;
    let mut submission = detail.submission;
    let code = std::mem::take(&mut submission.code);
    Ok(Json(SubmissionDetail {
        submission: submission.into(),
        code,
        cases: detail
            .cases
            .into_iter()
            .enumerate()
            .map(|(index, case)| SubmissionCase {
                index,
                name: case.name,
                verdict: case.verdict,
                time_ns: case.time_ns,
                input: case.input.map(json),
                expected: case.expected.map(json),
                output: case.output.map(json),
                stderr: case.stderr,
                message: case.message,
            })
            .collect(),
    }))
}

/// Code that was in the editor and never run, kept when something else took its place. It is no
/// submission: it has no verdict and counts in nothing.
#[derive(Serialize, ToSchema)]
pub(crate) struct NotRun {
    id: i64,
    slug: String,
    language: String,
    /// When it was kept, in milliseconds since the Unix epoch.
    created_at: i64,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct NotRunDetail {
    #[serde(flatten)]
    not_run: NotRun,
    code: String,
}

impl From<store::NotRun> for NotRunDetail {
    fn from(of: store::NotRun) -> Self {
        Self {
            not_run: NotRun {
                id: of.id,
                slug: of.slug,
                language: of.language,
                created_at: of.created_at,
            },
            code: of.code,
        }
    }
}

#[utoipa::path(
    get, path = "/api/not-run", operation_id = "listNotRun", tag = "history",
    summary = "List the code that was kept and never run, newest first",
    params(History),
    responses((status = 200, description = "Newest first", body = Vec<NotRun>), Failures),
)]
pub(crate) async fn list_not_run(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<History>,
) -> Result<Json<Vec<NotRun>>, ApiError> {
    let found = state
        .blocking(move |app| {
            let limit = Some(query.limit.unwrap_or(DEFAULT_LIMIT));
            let slug = query.slug.as_deref();
            let found = app.store(|store| reviews::not_run(store, slug, limit))?;
            if found.is_empty() {
                require_known(app, slug)?;
            }
            Ok(found)
        })
        .await?;
    Ok(Json(
        found
            .into_iter()
            .map(|one| NotRunDetail::from(one).not_run)
            .collect(),
    ))
}

#[utoipa::path(
    get, path = "/api/not-run/{id}", operation_id = "getNotRun", tag = "history",
    summary = "Read code that was kept and never run",
    params(("id" = i64, Path)),
    responses((status = 200, description = "The code", body = NotRunDetail), Failures),
)]
pub(crate) async fn get_not_run(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
) -> Result<Json<NotRunDetail>, ApiError> {
    let unknown = format!("there is no code that was not run `{id}`");
    let unknown = move || ApiError::not_found("unknown_not_run", unknown);
    let Ok(id) = id.parse::<i64>() else {
        return Err(unknown());
    };
    let found = state
        .blocking(move |app| app.store(|store| store.not_run(id))?.ok_or_else(unknown))
        .await?;
    Ok(Json(found.into()))
}
