//! Subjects: what the packs teach, each with its packs and its counts, and the `subject` filter of
//! the routes of topics, lessons and the path.

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{Catalog, Subject as CoreSubject, SubjectSummary as CoreSummary};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{ApiError, Failures};
use crate::state::AppState;

/// What a pack teaches (`pack.toml`'s `subject`): `algorithms`, the problems and their lessons,
/// `system-design`, `data-engineering` or `machine-learning`. A route that takes it answers for `algorithms` when it is
/// left out.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub(crate) enum Subject {
    #[default]
    Algorithms,
    SystemDesign,
    DataEngineering,
    MachineLearning,
}

impl From<CoreSubject> for Subject {
    fn from(of: CoreSubject) -> Self {
        match of {
            CoreSubject::Algorithms => Self::Algorithms,
            CoreSubject::SystemDesign => Self::SystemDesign,
            CoreSubject::DataEngineering => Self::DataEngineering,
            CoreSubject::MachineLearning => Self::MachineLearning,
        }
    }
}

impl From<Subject> for CoreSubject {
    fn from(of: Subject) -> Self {
        match of {
            Subject::Algorithms => Self::Algorithms,
            Subject::SystemDesign => Self::SystemDesign,
            Subject::DataEngineering => Self::DataEngineering,
            Subject::MachineLearning => Self::MachineLearning,
        }
    }
}

/// The subject a route asked for answers for: `subject`, which must be one an installed pack
/// teaches (404 `unknown_subject` if not), or Algorithms when it is left out.
pub(crate) fn chosen(catalog: &Catalog, subject: Option<Subject>) -> Result<CoreSubject, ApiError> {
    match subject {
        None => Ok(CoreSubject::Algorithms),
        Some(subject) => {
            let core = CoreSubject::from(subject);
            if catalog.has_subject(core) {
                Ok(core)
            } else {
                Err(ApiError::not_found(
                    "unknown_subject",
                    format!("no installed pack teaches `{core}`"),
                ))
            }
        }
    }
}

/// A subject some installed pack teaches, with its counts.
#[derive(Serialize, ToSchema)]
pub(crate) struct SubjectSummary {
    /// What the `subject` filter of the other routes takes.
    id: Subject,
    /// Its name as the app shows it: "Algorithms", "System design", "Data engineering", "Machine learning".
    name: String,
    /// The packs that teach it, in the order they loaded.
    packs: Vec<String>,
    /// How many topics its learning path has (`GET /api/path?subject=`).
    topics: usize,
    /// How many of them are done.
    topics_done: usize,
    /// How many wiki pages its packs have: the parts of its lessons, and any other page.
    pages: usize,
    /// How many of them are marked read.
    pages_read: usize,
    /// How many problems its packs have.
    problems: usize,
    /// How many of them are solved.
    solved: usize,
}

impl From<CoreSummary> for SubjectSummary {
    fn from(of: CoreSummary) -> Self {
        Self {
            id: of.subject.into(),
            name: of.subject.name().to_owned(),
            packs: of.packs,
            topics: of.topics,
            topics_done: of.topics_done,
            pages: of.pages,
            pages_read: of.pages_read,
            problems: of.problems,
            solved: of.solved,
        }
    }
}

#[utoipa::path(
    get, path = "/api/subjects", operation_id = "listSubjects", tag = "subjects",
    summary = "List the subjects the installed packs teach, with their counts",
    responses((status = 200, description = "Each subject an installed pack teaches, Algorithms first; one with no pack is not listed", body = Vec<SubjectSummary>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
) -> Result<Json<Vec<SubjectSummary>>, ApiError> {
    let subjects = state
        .blocking(|app| {
            let catalog = app.catalog();
            app.store(|store| catalog.subjects(store))
        })
        .await?;
    Ok(Json(subjects.into_iter().map(Into::into).collect()))
}
