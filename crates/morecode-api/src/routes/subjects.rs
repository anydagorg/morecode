//! Subjects: what the packs teach, each with what it holds and the progress on it.

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{Catalog, SubjectSummary};
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::{ApiError, Failures};
use crate::state::AppState;

/// A subject, such as Algorithms: the packs that name it in `pack.toml`, and what they hold.
#[derive(Serialize, ToSchema)]
pub(crate) struct Subject {
    /// The slug the packs write, such as `algorithms`: the `subject` filter of the wiki and the
    /// roadmaps.
    id: String,
    /// Its name, such as "System design".
    title: String,
    /// Its packs, in the order they loaded.
    packs: Vec<String>,
    /// The ids of its roadmaps, in the order they loaded; Learn lists the first one's topics.
    roadmaps: Vec<String>,
    /// How many different topics its roadmaps have.
    topics: usize,
    /// How many wiki pages (lessons) it has.
    pages: usize,
    /// How many problems it has.
    problems: usize,
    /// How many of them are solved.
    solved: usize,
}

impl From<SubjectSummary> for Subject {
    fn from(of: SubjectSummary) -> Self {
        Self {
            id: of.id,
            title: of.title,
            packs: of.packs,
            roadmaps: of.roadmaps,
            topics: of.topics,
            pages: of.pages,
            problems: of.problems,
            solved: of.solved,
        }
    }
}

/// `Ok` when `subject` is none or one some pack teaches.
pub(crate) fn known(catalog: &Catalog, subject: Option<&str>) -> Result<(), ApiError> {
    match subject {
        Some(id) if !catalog.has_subject(id) => Err(ApiError::not_found(
            "unknown_subject",
            format!("there is no subject `{id}`"),
        )),
        _ => Ok(()),
    }
}

#[utoipa::path(
    get, path = "/api/subjects", operation_id = "listSubjects", tag = "subjects",
    summary = "List the subjects the packs teach",
    responses((status = 200, description = "The subjects, in the order their first pack loaded: Algorithms first", body = [Subject]), Failures),
)]
pub(crate) async fn list(State(state): State<AppState>) -> Result<Json<Vec<Subject>>, ApiError> {
    let subjects = state
        .blocking(|app| {
            let catalog = app.catalog();
            app.store(|store| catalog.subjects(store))
        })
        .await?;
    Ok(Json(subjects.into_iter().map(Into::into).collect()))
}
