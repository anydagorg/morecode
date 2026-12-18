//! Problem sets: the packs' sets, read-only.

use axum::Json;
use axum::extract::State;
use morecode_core::sets;
use serde::Serialize;
use utoipa::ToSchema;

use super::problems::ProblemSummary;
use crate::error::{ApiError, ApiPath, Failures};
use crate::state::AppState;

/// How many of a set's problems of one difficulty there are, and how many are solved.
#[derive(Serialize, ToSchema)]
pub(crate) struct SetTally {
    total: usize,
    solved: usize,
}

impl From<sets::Tally> for SetTally {
    fn from(of: sets::Tally) -> Self {
        Self {
            total: of.total,
            solved: of.solved,
        }
    }
}

/// A set's progress.
#[derive(Serialize, ToSchema)]
pub(crate) struct SetCounts {
    total: usize,
    solved: usize,
    /// Tried and not solved.
    attempted: usize,
    easy: SetTally,
    medium: SetTally,
    hard: SetTally,
}

impl From<sets::Counts> for SetCounts {
    fn from(of: sets::Counts) -> Self {
        Self {
            total: of.total,
            solved: of.solved,
            attempted: of.attempted,
            easy: of.easy.into(),
            medium: of.medium.into(),
            hard: of.hard.into(),
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SetSummary {
    /// A pack's set is named by its file (`blind-75`).
    id: String,
    /// The pack it comes from.
    pack: String,
    title: String,
    description: String,
    counts: SetCounts,
}

impl From<sets::Summary> for SetSummary {
    fn from(of: sets::Summary) -> Self {
        Self {
            id: of.id,
            pack: of.pack,
            title: of.title,
            description: of.description,
            counts: of.counts.into(),
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SetEntry {
    /// Its number in the set, from 0, across the sections.
    position: usize,
    #[serde(flatten)]
    problem: ProblemSummary,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SetSection {
    /// Null for the one section of a set without sections.
    #[schema(required = true)]
    title: Option<String>,
    problems: Vec<SetEntry>,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct ProblemSet {
    #[serde(flatten)]
    summary: SetSummary,
    /// The problems in the set's order.
    sections: Vec<SetSection>,
}

impl From<sets::View> for ProblemSet {
    fn from(of: sets::View) -> Self {
        Self {
            summary: of.summary.into(),
            sections: of
                .sections
                .into_iter()
                .map(|section| SetSection {
                    title: section.title,
                    problems: section
                        .problems
                        .into_iter()
                        .map(|entry| SetEntry {
                            position: entry.position,
                            problem: entry.problem.into(),
                        })
                        .collect(),
                })
                .collect(),
        }
    }
}

/// Runs `work` with the catalog and a store connection.
async fn with<T: Send + 'static>(
    state: AppState,
    work: impl FnOnce(
        &morecode_core::catalog::Catalog,
        &morecode_core::store::Store,
    ) -> Result<T, sets::SetError>
    + Send
    + 'static,
) -> Result<T, ApiError> {
    state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| work(&catalog, store))
        })
        .await
}

#[utoipa::path(
    get, path = "/api/sets", operation_id = "listSets", tag = "sets",
    summary = "List the problem sets with your progress",
    responses((status = 200, description = "The packs' sets", body = Vec<SetSummary>), Failures),
)]
pub(crate) async fn list(State(state): State<AppState>) -> Result<Json<Vec<SetSummary>>, ApiError> {
    let found = with(state, sets::list).await?;
    Ok(Json(found.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get, path = "/api/sets/{id}", operation_id = "getSet", tag = "sets",
    summary = "Read a set with your progress on each problem",
    params(("id" = String, Path)),
    responses((status = 200, description = "The set", body = ProblemSet), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
) -> Result<Json<ProblemSet>, ApiError> {
    let view = with(state, move |catalog, store| sets::view(catalog, store, &id)).await?;
    Ok(Json(view.into()))
}
