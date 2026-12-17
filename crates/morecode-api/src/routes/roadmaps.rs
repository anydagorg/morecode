//! Roadmaps: the packs' topic graphs, with the user's progress per topic.

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{
    RoadmapSummary as Summary, RoadmapView, SetView, Tally, TopicView, Within,
};
use morecode_core::sets;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::problems::{Difficulty, Status};
use crate::error::{ApiError, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapSummary {
    id: String,
    pack: String,
    title: String,
    description: String,
    /// How many topics it has.
    topics: usize,
}

impl From<Summary> for RoadmapSummary {
    fn from(of: Summary) -> Self {
        Self {
            id: of.id,
            pack: of.pack,
            title: of.title,
            description: of.description,
            topics: of.topics,
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Roadmap {
    id: String,
    pack: String,
    title: String,
    description: String,
    /// By layer, then position.
    topics: Vec<RoadmapTopic>,
    edges: Vec<RoadmapEdge>,
    /// The set the counts and the problems are within; null when `set` was not asked for.
    #[schema(required = true)]
    set: Option<RoadmapSet>,
}

/// The set a roadmap is counted within.
#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapSet {
    id: String,
    title: String,
    /// How many of the set's problems are on no topic of this roadmap: their main topic is not one
    /// of its topics, so the graph does not count them.
    unplaced: usize,
}

impl From<SetView> for RoadmapSet {
    fn from(of: SetView) -> Self {
        Self {
            id: of.id,
            title: of.title,
            unplaced: of.unplaced,
        }
    }
}

/// A prerequisite and a topic that comes after it, by name.
#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapEdge {
    from: String,
    to: String,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapTopic {
    name: String,
    /// The length of the longest path to it from a topic with no prerequisites.
    layer: u32,
    /// Its place in the layer, from 0.
    position: u32,
    total: usize,
    solved: usize,
    /// Submitted and not solved yet.
    attempted: usize,
    by_difficulty: RoadmapByDifficulty,
    /// Every problem is solved, and there is at least one. Topics after one that is not done are
    /// open all the same.
    done: bool,
    /// Every problem whose main topic (the first of its `topics`) this is, by pack and then the
    /// pack's order; within the set when one was asked for. The counts are of these; the `topic` filter of `GET /api/problems` also finds
    /// the problems that have it as another topic.
    problems: Vec<RoadmapProblem>,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapByDifficulty {
    easy: RoadmapTally,
    medium: RoadmapTally,
    hard: RoadmapTally,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapTally {
    total: usize,
    solved: usize,
}

impl From<Tally> for RoadmapTally {
    fn from(of: Tally) -> Self {
        Self {
            total: of.total,
            solved: of.solved,
        }
    }
}

#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapProblem {
    slug: String,
    title: String,
    difficulty: Difficulty,
    status: Status,
}

impl From<TopicView> for RoadmapTopic {
    fn from(of: TopicView) -> Self {
        Self {
            name: of.name,
            layer: of.layer,
            position: of.position,
            total: of.total,
            solved: of.solved,
            attempted: of.attempted,
            by_difficulty: RoadmapByDifficulty {
                easy: of.by_difficulty.easy.into(),
                medium: of.by_difficulty.medium.into(),
                hard: of.by_difficulty.hard.into(),
            },
            done: of.done,
            problems: of
                .problems
                .into_iter()
                .map(|problem| RoadmapProblem {
                    slug: problem.slug,
                    title: problem.title,
                    difficulty: problem.difficulty.into(),
                    status: problem.status.into(),
                })
                .collect(),
        }
    }
}

impl From<RoadmapView> for Roadmap {
    fn from(of: RoadmapView) -> Self {
        Self {
            id: of.id,
            pack: of.pack,
            title: of.title,
            description: of.description,
            topics: of.topics.into_iter().map(Into::into).collect(),
            edges: of
                .edges
                .into_iter()
                .map(|(from, to)| RoadmapEdge { from, to })
                .collect(),
            set: of.set.map(Into::into),
        }
    }
}

#[utoipa::path(
    get, path = "/api/roadmaps", operation_id = "listRoadmaps", tag = "roadmaps",
    summary = "List the roadmaps",
    responses((status = 200, description = "The packs' roadmaps", body = [RoadmapSummary]), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
) -> Result<Json<Vec<RoadmapSummary>>, ApiError> {
    let roadmaps = state.blocking(|app| Ok(app.catalog().roadmaps())).await?;
    Ok(Json(roadmaps.into_iter().map(Into::into).collect()))
}

/// What `GET /api/roadmaps/{id}` takes.
#[derive(Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(deny_unknown_fields)]
pub(crate) struct RoadmapQuery {
    /// Count only the problems of this set (an id `GET /api/sets` lists): each topic's `problems`,
    /// `solved` and `total` are within it. Left out or empty, they are of every problem.
    set: Option<String>,
}

#[utoipa::path(
    get, path = "/api/roadmaps/{id}", operation_id = "getRoadmap", tag = "roadmaps",
    summary = "See a roadmap's topics and the progress on each, within a set if asked",
    params(("id" = String, Path), RoadmapQuery),
    responses((status = 200, description = "The topic graph", body = Roadmap), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
    ApiQuery(RoadmapQuery { set }): ApiQuery<RoadmapQuery>,
) -> Result<Json<Roadmap>, ApiError> {
    let roadmap = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| -> Result<_, sets::SetError> {
                let within = match set.as_deref().filter(|set| !set.is_empty()) {
                    Some(set) => {
                        let view = sets::view(&catalog, store, set)?;
                        Some(Within {
                            id: view.summary.id,
                            title: view.summary.title,
                            slugs: view
                                .sections
                                .iter()
                                .flat_map(|section| &section.problems)
                                .map(|entry| entry.problem.slug.clone())
                                .collect(),
                        })
                    }
                    None => None,
                };
                Ok(catalog.roadmap_within(store, &id, within.as_ref())?)
            })?
            .ok_or_else(|| {
                ApiError::not_found("unknown_roadmap", format!("there is no roadmap `{id}`"))
            })
        })
        .await?;
    Ok(Json(roadmap.into()))
}
