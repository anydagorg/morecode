//! The editor's side: drafts, and lint and format, which wait for ruff (#17).

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use morecode_core::progress;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, ApiJson, ApiPath, Failures};
use crate::state::AppState;

/// What the editor shows for a problem.
#[derive(Serialize, ToSchema)]
pub(crate) struct Draft {
    code: String,
    /// When the draft was saved, in milliseconds since the Unix epoch; `null` when this is the
    /// problem's starter code.
    #[schema(required = true)]
    saved_at: Option<i64>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct Code {
    code: String,
}

fn load(app: &crate::state::App, slug: &str) -> Result<Draft, ApiError> {
    let catalog = app.catalog();
    // A draft outlives its problem in the store; the routes serve only problems there are.
    if !catalog.contains(slug) {
        return Err(ApiError::unknown_problem(slug));
    }
    let code = app
        .store(|store| progress::load_draft(store, &catalog, slug))?
        .ok_or_else(|| ApiError::unknown_problem(slug))?;
    Ok(Draft {
        code: code.code,
        saved_at: code.saved_at,
    })
}

#[utoipa::path(
    get, path = "/api/drafts/{slug}", operation_id = "getDraft", tag = "drafts",
    summary = "Read the draft of a problem, or its starter code",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The code", body = Draft), Failures),
)]
pub(crate) async fn get_draft(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Draft>, ApiError> {
    let draft = state.blocking(move |app| load(app, &slug)).await?;
    Ok(Json(draft))
}

#[utoipa::path(
    put, path = "/api/drafts/{slug}", operation_id = "saveDraft", tag = "drafts",
    summary = "Save the draft of a problem",
    params(("slug" = String, Path)),
    request_body = Code,
    responses((status = 200, description = "The saved draft", body = Draft), Failures),
)]
pub(crate) async fn save_draft(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
    ApiJson(body): ApiJson<Code>,
) -> Result<Json<Draft>, ApiError> {
    let draft = state
        .blocking(move |app| {
            app.require(&slug)?;
            app.store(|store| progress::save_draft(store, &slug, &body.code))?;
            load(app, &slug)
        })
        .await?;
    Ok(Json(draft))
}

#[utoipa::path(
    delete, path = "/api/drafts/{slug}", operation_id = "resetDraft", tag = "drafts",
    summary = "Throw the draft away and go back to the starter code",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The starter code", body = Draft), Failures),
)]
pub(crate) async fn reset_draft(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Draft>, ApiError> {
    let draft = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let starter = app
                .store(|store| progress::reset_draft(store, &catalog, &slug))?
                .ok_or_else(|| ApiError::unknown_problem(&slug))?;
            Ok(Draft {
                code: starter,
                saved_at: None,
            })
        })
        .await?;
    Ok(Json(draft))
}

fn not_yet(what: &str) -> ApiError {
    ApiError::new(
        StatusCode::NOT_IMPLEMENTED,
        "not_implemented",
        format!("{what} is not available in this version yet"),
    )
}

#[utoipa::path(
    post, path = "/api/lint", operation_id = "lintCode", tag = "drafts",
    summary = "Lint Python code (not available yet)",
    request_body = Code,
    responses(Failures),
)]
pub(crate) async fn lint(ApiJson(_): ApiJson<Code>) -> ApiError {
    not_yet("linting")
}

#[utoipa::path(
    post, path = "/api/format", operation_id = "formatCode", tag = "drafts",
    summary = "Format Python code (not available yet)",
    request_body = Code,
    responses(Failures),
)]
pub(crate) async fn format(ApiJson(_): ApiJson<Code>) -> ApiError {
    not_yet("formatting")
}
