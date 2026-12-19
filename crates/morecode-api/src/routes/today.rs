//! What to do today: for each area, the reviews due, the problem to continue and the next topic.

use axum::Json;
use axum::extract::State;
use morecode_core::today::{self, Area as CoreArea, Step as CoreStep, Today as CoreToday};
use serde::Serialize;
use utoipa::ToSchema;

use super::cards::DeckState;
use super::problems::ProblemSummary;
use super::reviews::Review;
use super::wiki::{Reads, WikiPageSummary};
use crate::error::{ApiError, Failures};
use crate::state::AppState;

/// What to do today in every area.
#[derive(Serialize, ToSchema)]
pub(crate) struct Today {
    /// One per subject an installed pack teaches, Algorithms first and always there. Every
    /// problem is Algorithms': another subject's area has its decks and no problems.
    areas: Vec<Area>,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Area {
    id: String,
    name: String,
    /// Its problems with an accepted Submit.
    solved: usize,
    /// All its problems.
    total: usize,
    /// Problems solved for the first time since Monday, where the user is. A review is not one.
    solved_this_week: usize,
    /// How many flashcards its decks have.
    cards: usize,
    /// How many of them are known: their last answer was right ("32 of 160 cards known").
    cards_known: usize,
    /// In this order, each left out when there is none: `review`, `continue`, `next_topic`.
    steps: Vec<Step>,
}

/// One thing to do, tagged by its `kind`.
#[derive(Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub(crate) enum Step {
    Review(ReviewStep),
    Continue(ContinueStep),
    NextTopic(NextTopicStep),
}

/// The problems to review today, as `GET /api/reviews` lists them in `today`, and the area's decks
/// with a card due.
#[derive(Serialize, ToSchema)]
pub(crate) struct ReviewStep {
    /// In the review queue's order; only Algorithms' area has problems. Never empty together with
    /// `decks`.
    problems: Vec<Review>,
    /// The area's decks with a card due, in the review queue's order: the most overdue first.
    decks: Vec<DeckState>,
    /// How long they take, in seconds: for each, the usual time of a solve at its difficulty.
    /// Left out until every difficulty among them has a timed solve.
    #[serde(skip_serializing_if = "Option::is_none")]
    estimate_seconds: Option<u64>,
}

/// The problem last worked on and not solved: it has a draft or a Run or Submit.
#[derive(Serialize, ToSchema)]
pub(crate) struct ContinueStep {
    problem: ProblemSummary,
    /// When its draft was saved, in milliseconds since the Unix epoch. Left out when it has none
    /// and was only submitted.
    #[serde(skip_serializing_if = "Option::is_none")]
    draft_saved_at: Option<i64>,
    /// When it was last worked on, in milliseconds since the Unix epoch: the later of its draft
    /// and its last Run or Submit.
    last_worked_at: i64,
    /// The usual (median) time of a solve at its difficulty, in seconds. Left out until one is
    /// timed.
    #[serde(skip_serializing_if = "Option::is_none")]
    usual_seconds: Option<u64>,
}

/// The first topic of the learning path, in its order, that has problems left.
#[derive(Serialize, ToSchema)]
pub(crate) struct NextTopicStep {
    topic: String,
    /// Problems solved, counted under their main topic.
    solved: usize,
    total: usize,
    /// The first lesson to read: the topic's overview, else its page with the lowest `order`. Left
    /// out when the topic has no page.
    #[serde(skip_serializing_if = "Option::is_none")]
    lesson: Option<WikiPageSummary>,
}

impl Step {
    fn new(of: CoreStep, reads: &Reads) -> Self {
        match of {
            CoreStep::Review(step) => Self::Review(ReviewStep {
                problems: step.problems.into_iter().map(Into::into).collect(),
                decks: step.decks.into_iter().map(Into::into).collect(),
                estimate_seconds: step.estimate_seconds,
            }),
            CoreStep::Continue(step) => Self::Continue(ContinueStep {
                problem: step.problem.into(),
                draft_saved_at: step.draft_saved_at,
                last_worked_at: step.last_worked_at,
                usual_seconds: step.usual_seconds,
            }),
            CoreStep::NextTopic(step) => Self::NextTopic(NextTopicStep {
                topic: step.topic,
                solved: step.solved,
                total: step.total,
                lesson: step.lesson.map(|page| WikiPageSummary::new(page, reads)),
            }),
        }
    }
}

impl Area {
    fn new(of: CoreArea, reads: &Reads) -> Self {
        Self {
            id: of.id,
            name: of.name,
            solved: of.solved,
            total: of.total,
            solved_this_week: of.solved_this_week,
            cards: of.cards,
            cards_known: of.cards_known,
            steps: of
                .steps
                .into_iter()
                .map(|step| Step::new(step, reads))
                .collect(),
        }
    }
}

impl Today {
    fn new(of: CoreToday, reads: &Reads) -> Self {
        Self {
            areas: of
                .areas
                .into_iter()
                .map(|area| Area::new(area, reads))
                .collect(),
        }
    }
}

#[utoipa::path(
    get, path = "/api/today", operation_id = "getToday", tag = "progress",
    summary = "See what to do today in each subject's area: the reviews and decks due, the problem to continue, the next topic",
    description = "The steps of an area come in the order to do them, each left out when there is \
                   none. Days are the user's local days.",
    responses((status = 200, description = "Today's steps", body = Today), Failures),
)]
pub(crate) async fn get_today(State(state): State<AppState>) -> Result<Json<Today>, ApiError> {
    let found = state
        .blocking(|app| {
            let catalog = app.catalog();
            app.store(|store| {
                Ok::<_, ApiError>((today::today(store, &catalog)?, store.lesson_reads()?))
            })
        })
        .await?;
    let (found, reads) = found;
    Ok(Json(Today::new(found, &reads)))
}
