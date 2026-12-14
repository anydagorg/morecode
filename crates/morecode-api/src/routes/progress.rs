//! What is solved, attempted and not started, and the stars.

use std::collections::HashMap;

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::SearchQuery;
use morecode_core::progress;
use serde::Serialize;
use utoipa::ToSchema;

use super::problems::{self, Difficulty, Status};
use crate::error::{ApiError, ApiPath, Failures};
use crate::state::AppState;

#[derive(Serialize, ToSchema)]
pub(crate) struct ProblemProgress {
    slug: String,
    title: String,
    difficulty: Difficulty,
    status: Status,
    starred: bool,
    /// The fastest accepted submission.
    #[schema(required = true)]
    best_submission: Option<i64>,
    #[schema(required = true)]
    best_runtime_ns: Option<u64>,
    /// When it was first solved, in milliseconds since the Unix epoch.
    #[schema(required = true)]
    solved_at: Option<i64>,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Progress {
    solved: usize,
    attempted: usize,
    /// Not started.
    todo: usize,
    /// Every problem, in the list's order.
    problems: Vec<ProblemProgress>,
}

#[utoipa::path(
    get, path = "/api/progress", operation_id = "getProgress", tag = "progress",
    summary = "See what is solved, attempted and not started",
    responses((status = 200, description = "Counts and each problem", body = Progress), Failures),
)]
pub(crate) async fn overview(State(state): State<AppState>) -> Result<Json<Progress>, ApiError> {
    let progress = state
        .blocking(|app| {
            let catalog = app.catalog();
            let (listed, recorded) = app.store(|store| {
                // In the order of the problem list, which must not give topics away either.
                let query = SearchQuery {
                    sort: problems::default_sort(store.blind()?, false),
                    ..SearchQuery::default()
                };
                Ok::<_, morecode_core::catalog::CatalogError>((
                    catalog.search(store, &query)?,
                    store.all_progress()?,
                ))
            })?;
            let mut recorded: HashMap<String, _> = recorded
                .into_iter()
                .map(|progress| (progress.slug.clone(), progress))
                .collect();
            let problems: Vec<ProblemProgress> = listed
                .into_iter()
                .map(|problem| {
                    let done = recorded.remove(&problem.slug);
                    ProblemProgress {
                        slug: problem.slug,
                        title: problem.title,
                        difficulty: problem.difficulty.into(),
                        status: problem.status.into(),
                        starred: problem.starred,
                        best_submission: done.as_ref().and_then(|p| p.best_submission),
                        best_runtime_ns: problem.best_runtime_ns,
                        solved_at: done.as_ref().and_then(|p| p.solved_at),
                    }
                })
                .collect();
            let count = |status| problems.iter().filter(|p| p.status == status).count();
            Ok(Progress {
                solved: count(Status::Solved),
                attempted: count(Status::Attempted),
                todo: count(Status::Todo),
                problems,
            })
        })
        .await?;
    Ok(Json(progress))
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Star {
    slug: String,
    starred: bool,
}

async fn set(state: AppState, slug: String, starred: bool) -> Result<Json<Star>, ApiError> {
    let star = state
        .blocking(move |app| {
            app.require(&slug)?;
            app.store(|store| progress::set_star(store, &slug, starred))?;
            Ok(Star { slug, starred })
        })
        .await?;
    Ok(Json(star))
}

#[utoipa::path(
    put, path = "/api/stars/{slug}", operation_id = "starProblem", tag = "progress",
    summary = "Star a problem",
    params(("slug" = String, Path)),
    responses((status = 200, description = "Starred", body = Star), Failures),
)]
pub(crate) async fn star(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Star>, ApiError> {
    set(state, slug, true).await
}

#[utoipa::path(
    delete, path = "/api/stars/{slug}", operation_id = "unstarProblem", tag = "progress",
    summary = "Unstar a problem",
    params(("slug" = String, Path)),
    responses((status = 200, description = "Not starred", body = Star), Failures),
)]
pub(crate) async fn unstar(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Star>, ApiError> {
    set(state, slug, false).await
}
