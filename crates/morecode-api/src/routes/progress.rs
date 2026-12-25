//! What is solved, attempted and not started, and the stars.

use std::collections::HashMap;

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::SearchQuery;
use morecode_core::progress;
use serde::Serialize;
use utoipa::ToSchema;

use super::problems::{self, Difficulty, Status};
use super::subjects::Subject;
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

/// How many problems there are and how many are solved.
#[derive(Serialize, ToSchema)]
pub(crate) struct StatsTally {
    solved: usize,
    total: usize,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct StatsByDifficulty {
    easy: StatsTally,
    medium: StatsTally,
    hard: StatsTally,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct StatsWeek {
    /// The day the week begins (a Monday), local, as `YYYY-MM-DD`.
    start: String,
    /// Problems solved for the first time in this week.
    new: usize,
    /// Problems solved again on a later day in this week, at most one for each problem and day.
    reviewed: usize,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct StatsTopic {
    /// The subject it is a topic of: two subjects may have a topic of the same name.
    subject: Subject,
    name: String,
    total: usize,
    solved: usize,
    /// How many of the solved problems had their first Submit ever accepted (skipping
    /// `internal_error`).
    right_first_time: usize,
    /// The median of the timed solves, in seconds; `null` when none was timed.
    #[schema(required = true)]
    usual_time_seconds: Option<f64>,
    /// Three of its problems are solved. Ranked topics come first, the weakest first.
    ranked: bool,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Stats {
    /// Loaded problems with an accepted Submit.
    solved: usize,
    /// All loaded problems.
    total: usize,
    by_difficulty: StatsByDifficulty,
    /// The last 12 weeks, this one included, oldest first.
    weeks: Vec<StatsWeek>,
    /// Ranked topics first, weakest first, then the unranked by name. A problem counts under its
    /// main topic only.
    topics: Vec<StatsTopic>,
}

impl From<progress::Stats> for Stats {
    fn from(of: progress::Stats) -> Self {
        let tally = |tally: progress::Tally| StatsTally {
            solved: tally.solved,
            total: tally.total,
        };
        Self {
            solved: of.solved,
            total: of.total,
            by_difficulty: StatsByDifficulty {
                easy: tally(of.by_difficulty.easy),
                medium: tally(of.by_difficulty.medium),
                hard: tally(of.by_difficulty.hard),
            },
            weeks: of
                .weeks
                .into_iter()
                .map(|week| StatsWeek {
                    start: week.start.to_string(),
                    new: week.new,
                    reviewed: week.reviewed,
                })
                .collect(),
            topics: of
                .topics
                .into_iter()
                .map(|topic| StatsTopic {
                    subject: topic.subject.into(),
                    name: topic.name,
                    total: topic.total,
                    solved: topic.solved,
                    right_first_time: topic.right_first_time,
                    usual_time_seconds: topic.usual_time_seconds,
                    ranked: topic.ranked,
                })
                .collect(),
        }
    }
}

#[utoipa::path(
    get, path = "/api/stats", operation_id = "getStats", tag = "progress",
    summary = "See solved problems, the last 12 weeks and the topics to work on",
    responses((status = 200, description = "The stats", body = Stats), Failures),
)]
pub(crate) async fn stats(State(state): State<AppState>) -> Result<Json<Stats>, ApiError> {
    let stats = state.blocking(|app| app.store(progress::stats)).await?;
    Ok(Json(stats.into()))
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
