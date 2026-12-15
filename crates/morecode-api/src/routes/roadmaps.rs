//! Roadmaps: the packs' topic graphs, with the user's progress per topic.

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{RoadmapSummary as Summary, RoadmapView, Tally, TopicView};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::problems::{Difficulty, Status};
use crate::error::{ApiError, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

#[derive(Serialize, ToSchema)]
pub(crate) struct RoadmapSummary {
    id: String,
    pack: String,
    /// What its pack teaches, as `GET /api/subjects` names it.
    subject: String,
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
            subject: of.subject,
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
    /// What its pack teaches, as `GET /api/subjects` names it.
    subject: String,
    title: String,
    description: String,
    /// By layer, then position.
    topics: Vec<RoadmapTopic>,
    edges: Vec<RoadmapEdge>,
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
    /// Its place in the order to read the topics, from 0: the file's order, each topic after the
    /// ones it builds on. Learn lists them so, and the wiki lists their pages so.
    order: u32,
    total: usize,
    solved: usize,
    /// Submitted and not solved yet.
    attempted: usize,
    by_difficulty: RoadmapByDifficulty,
    /// Every problem is solved, and there is at least one. Topics after one that is not done are
    /// open all the same.
    done: bool,
    /// Every problem whose main topic (the first of its `topics`) this is, by pack and then the
    /// pack's order. The counts are of these; the `topic` filter of `GET /api/problems` also finds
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
            order: of.order,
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
            subject: of.subject,
            title: of.title,
            description: of.description,
            topics: of.topics.into_iter().map(Into::into).collect(),
            edges: of
                .edges
                .into_iter()
                .map(|(from, to)| RoadmapEdge { from, to })
                .collect(),
        }
    }
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct RoadmapFilter {
    /// Only the roadmaps of this subject, as `GET /api/subjects` names it.
    subject: Option<String>,
}

#[utoipa::path(
    get, path = "/api/roadmaps", operation_id = "listRoadmaps", tag = "roadmaps",
    summary = "List the roadmaps",
    params(RoadmapFilter),
    responses((status = 200, description = "The packs' roadmaps, in the order the packs loaded", body = [RoadmapSummary]), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(filter): ApiQuery<RoadmapFilter>,
) -> Result<Json<Vec<RoadmapSummary>>, ApiError> {
    let roadmaps = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = filter.subject.as_deref();
            super::subjects::known(&catalog, subject)?;
            Ok(catalog.roadmaps(subject))
        })
        .await?;
    Ok(Json(roadmaps.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get, path = "/api/roadmaps/{id}", operation_id = "getRoadmap", tag = "roadmaps",
    summary = "See a roadmap's topics and the progress on each",
    params(("id" = String, Path)),
    responses((status = 200, description = "The topic graph", body = Roadmap), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<String>,
) -> Result<Json<Roadmap>, ApiError> {
    let roadmap = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| catalog.roadmap(store, &id))?
                .ok_or_else(|| {
                    ApiError::not_found("unknown_roadmap", format!("there is no roadmap `{id}`"))
                })
        })
        .await?;
    Ok(Json(roadmap.into()))
}
