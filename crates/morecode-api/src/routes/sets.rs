//! Problem sets: reading them all, and making and changing the user's own. A pack's set is
//! read-only, which `morecode_core::sets` enforces for every door.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use morecode_core::sets;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::problems::ProblemSummary;
use crate::error::{ApiError, ApiJson, ApiPath, Failures};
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

/// A set's progress, over the problems a pack has now.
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
    /// A pack's set is named by its file (`blind-75`), one of yours `my-<number>`.
    id: String,
    /// The pack it comes from, which makes it read-only; null for one of yours.
    #[schema(required = true)]
    pack: Option<String>,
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

/// A problem of one of your sets that no pack has now.
#[derive(Serialize, ToSchema)]
pub(crate) struct MissingProblem {
    position: usize,
    slug: String,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct ProblemSet {
    #[serde(flatten)]
    summary: SetSummary,
    /// The problems in the set's order.
    sections: Vec<SetSection>,
    missing: Vec<MissingProblem>,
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
            missing: of
                .missing
                .into_iter()
                .map(|missing| MissingProblem {
                    position: missing.position,
                    slug: missing.slug,
                })
                .collect(),
        }
    }
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewSet {
    title: String,
    #[serde(default)]
    description: String,
}

/// What is left out stays as it is.
#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct SetUpdate {
    title: Option<String>,
    description: Option<String>,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct SetMove {
    /// Where it goes, counted from 0; past the end is the end.
    position: usize,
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
    summary = "List the problem sets, the packs' and yours, with your progress",
    responses((status = 200, description = "The packs' sets, then yours", body = Vec<SetSummary>), Failures),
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

#[utoipa::path(
    post, path = "/api/sets", operation_id = "createSet", tag = "sets",
    summary = "Make a set of your own",
    request_body = NewSet,
    responses((status = 201, description = "The new, empty set", body = ProblemSet), Failures),
)]
pub(crate) async fn create(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewSet>,
) -> Result<(StatusCode, Json<ProblemSet>), ApiError> {
    let view = with(state, move |catalog, store| {
        sets::create(catalog, store, &new.title, &new.description)
    })
    .await?;
    Ok((StatusCode::CREATED, Json(view.into())))
}

#[utoipa::path(
    patch, path = "/api/sets/{id}", operation_id = "updateSet", tag = "sets",
    summary = "Rename or describe one of your sets",
    params(("id" = String, Path)),
    request_body = SetUpdate,
    responses((status = 200, description = "The set", body = ProblemSet), Failures),
)]
pub(crate) async fn update(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
    ApiJson(update): ApiJson<SetUpdate>,
) -> Result<Json<ProblemSet>, ApiError> {
    let view = with(state, move |catalog, store| {
        sets::update(
            catalog,
            store,
            &id,
            update.title.as_deref(),
            update.description.as_deref(),
        )
    })
    .await?;
    Ok(Json(view.into()))
}

#[utoipa::path(
    delete, path = "/api/sets/{id}", operation_id = "deleteSet", tag = "sets",
    summary = "Delete one of your sets",
    params(("id" = String, Path)),
    responses((status = 204, description = "Deleted"), Failures),
)]
pub(crate) async fn delete(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
) -> Result<StatusCode, ApiError> {
    with(state, move |catalog, store| {
        sets::delete(catalog, store, &id)
    })
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[utoipa::path(
    put, path = "/api/sets/{id}/problems/{slug}", operation_id = "addToSet", tag = "sets",
    summary = "Add a problem to the end of one of your sets",
    params(("id" = String, Path), ("slug" = String, Path)),
    responses((status = 200, description = "The set", body = ProblemSet), Failures),
)]
pub(crate) async fn add(
    State(state): State<AppState>,
    ApiPath((id, slug)): ApiPath<(String, String)>,
) -> Result<Json<ProblemSet>, ApiError> {
    let view = with(state, move |catalog, store| {
        sets::add(catalog, store, &id, &slug)
    })
    .await?;
    Ok(Json(view.into()))
}

#[utoipa::path(
    patch, path = "/api/sets/{id}/problems/{slug}", operation_id = "moveInSet", tag = "sets",
    summary = "Move a problem within one of your sets",
    params(("id" = String, Path), ("slug" = String, Path)),
    request_body = SetMove,
    responses((status = 200, description = "The set", body = ProblemSet), Failures),
)]
pub(crate) async fn move_one(
    State(state): State<AppState>,
    ApiPath((id, slug)): ApiPath<(String, String)>,
    ApiJson(to): ApiJson<SetMove>,
) -> Result<Json<ProblemSet>, ApiError> {
    let view = with(state, move |catalog, store| {
        sets::move_to(catalog, store, &id, &slug, to.position)
    })
    .await?;
    Ok(Json(view.into()))
}

#[utoipa::path(
    delete, path = "/api/sets/{id}/problems/{slug}", operation_id = "removeFromSet", tag = "sets",
    summary = "Take a problem out of one of your sets",
    params(("id" = String, Path), ("slug" = String, Path)),
    responses((status = 200, description = "The set", body = ProblemSet), Failures),
)]
pub(crate) async fn remove(
    State(state): State<AppState>,
    ApiPath((id, slug)): ApiPath<(String, String)>,
) -> Result<Json<ProblemSet>, ApiError> {
    let view = with(state, move |catalog, store| {
        sets::remove(catalog, store, &id, &slug)
    })
    .await?;
    Ok(Json(view.into()))
}
