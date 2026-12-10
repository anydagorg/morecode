//! The user's own test cases.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use morecode_core::progress;
use morecode_core::store::{CaseOrigin, CustomCase};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use utoipa::ToSchema;

use crate::error::{ApiError, ApiJson, ApiPath, Failures};
use crate::state::{App, AppState};

#[derive(Debug, Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Origin {
    Typed,
    /// Kept from a failing case of a run.
    Kept,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct TestCase {
    id: i64,
    /// One value per parameter.
    input: Value,
    /// `null`: a Run takes the reference solution's answer.
    #[schema(required = true)]
    expected: Option<Value>,
    origin: Origin,
    #[schema(required = true)]
    source_submission: Option<i64>,
    /// Milliseconds since the Unix epoch.
    created_at: i64,
}

impl From<CustomCase> for TestCase {
    fn from(of: CustomCase) -> Self {
        let json = |text: String| serde_json::from_str(&text).unwrap_or(Value::String(text));
        Self {
            id: of.id,
            input: json(of.input),
            expected: of.expected.map(json),
            origin: match of.origin {
                CaseOrigin::Typed => Origin::Typed,
                CaseOrigin::Kept => Origin::Kept,
            },
            source_submission: of.source_submission,
            created_at: of.created_at,
        }
    }
}

/// Either a case typed in (`input`, and `expected` if known), or a failing case to keep from a
/// recorded run (`submission` and `index`).
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewCase {
    /// One value per parameter.
    input: Option<Vec<Value>>,
    expected: Option<Value>,
    /// The run to keep a case from.
    submission: Option<i64>,
    /// The case's position in that run, from 0.
    index: Option<usize>,
}

fn find(app: &App, slug: &str, id: i64) -> Result<CustomCase, ApiError> {
    app.store(|store| progress::custom_cases(store, slug))?
        .into_iter()
        .find(|case| case.id == id)
        .ok_or_else(|| ApiError::internal("the case just added is gone"))
}

#[utoipa::path(
    get, path = "/api/problems/{slug}/cases", operation_id = "listTestCases", tag = "cases",
    summary = "List your own test cases of a problem",
    params(("slug" = String, Path)),
    responses((status = 200, description = "Oldest first", body = Vec<TestCase>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Vec<TestCase>>, ApiError> {
    let cases = state
        .blocking(move |app| {
            app.require(&slug)?;
            app.store(|store| progress::custom_cases(store, &slug))
        })
        .await?;
    Ok(Json(cases.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    post, path = "/api/problems/{slug}/cases", operation_id = "addTestCase", tag = "cases",
    summary = "Add a test case, or keep a failing one from a run",
    params(("slug" = String, Path)),
    request_body = NewCase,
    responses((status = 201, description = "The stored case", body = TestCase), Failures),
)]
pub(crate) async fn add(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
    ApiJson(new): ApiJson<NewCase>,
) -> Result<(StatusCode, Json<TestCase>), ApiError> {
    let case = state
        .blocking(move |app| {
            let problem = app
                .catalog()
                .problem(&slug)?
                .ok_or_else(|| ApiError::unknown_problem(&slug))?;
            let id = match new {
                NewCase {
                    input: Some(input),
                    expected,
                    submission: None,
                    index: None,
                } => app.store(|store| {
                    progress::add_case(store, &problem, &input, expected.as_ref())
                })?,
                NewCase {
                    input: None,
                    expected: None,
                    submission: Some(submission),
                    index: Some(index),
                } => app.store(|store| progress::keep_case(store, &problem, submission, index))?,
                _ => {
                    return Err(ApiError::refused(
                        "invalid_case",
                        "give `input` (and `expected` if you know it) to add a case, or \
                         `submission` and `index` to keep one from a run",
                    ));
                }
            };
            find(app, &slug, id)
        })
        .await?;
    Ok((StatusCode::CREATED, Json(case.into())))
}

#[utoipa::path(
    delete, path = "/api/problems/{slug}/cases/{id}", operation_id = "deleteTestCase",
    tag = "cases", summary = "Delete one of your test cases",
    params(("slug" = String, Path), ("id" = i64, Path)),
    responses((status = 204, description = "Deleted"), Failures),
)]
pub(crate) async fn delete(
    State(state): State<AppState>,
    ApiPath((slug, id)): ApiPath<(String, String)>,
) -> Result<StatusCode, ApiError> {
    state
        .blocking(move |app| {
            app.require(&slug)?;
            let unknown =
                || ApiError::not_found("unknown_case", format!("`{slug}` has no test case `{id}`"));
            let number: i64 = id.parse().map_err(|_| unknown())?;
            if app.store(|store| progress::delete_case(store, &slug, number))? {
                Ok(StatusCode::NO_CONTENT)
            } else {
                Err(unknown())
            }
        })
        .await
}
