//! The learning path of a subject: its topics in order and in groups, each with its lesson, its
//! problems and the user's progress.

use axum::Json;
use axum::extract::State;
use morecode_core::catalog::{
    LearningPath, Lesson as CoreLesson, Part as CorePart, PathTopic, TopicRef as CoreRef,
    TopicState as CoreState,
};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::problems::{Difficulty, Status};
use super::subjects::{Subject, chosen};
use crate::error::{ApiError, ApiQuery, Failures};
use crate::state::AppState;

/// How far the user is on a topic. A topic is `done` when its lesson is read (every page of it
/// marked read), every problem is solved and every card of its deck is known (its last answer was
/// right); `in_progress` when it is not done and a page is read, a problem is started or a card
/// was answered; `not_started` otherwise.
#[derive(Debug, Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum TopicState {
    NotStarted,
    InProgress,
    Done,
}

impl From<CoreState> for TopicState {
    fn from(of: CoreState) -> Self {
        match of {
            CoreState::NotStarted => Self::NotStarted,
            CoreState::InProgress => Self::InProgress,
            CoreState::Done => Self::Done,
        }
    }
}

/// A topic that another comes after.
#[derive(Serialize, ToSchema)]
pub(crate) struct PathTopicRef {
    /// Its place on the path, from 1.
    number: u32,
    slug: String,
    name: String,
}

impl From<CoreRef> for PathTopicRef {
    fn from(of: CoreRef) -> Self {
        Self {
            number: of.number,
            slug: of.slug,
            name: of.name,
        }
    }
}

/// One page of a lesson: a wiki page.
#[derive(Serialize, ToSchema)]
pub(crate) struct LessonPart {
    /// The wiki page's slug: `GET /api/wiki/{slug}` reads it, and `PUT /api/wiki/{slug}/read`
    /// marks it read.
    slug: String,
    title: String,
    /// It is the topic's overview. It comes first.
    overview: bool,
    /// Its read time in minutes: its words over 200 a minute, at least 1.
    minutes: u32,
    /// The page is marked read.
    read: bool,
    /// When it was marked read, in milliseconds since the Unix epoch; null when it is not.
    #[schema(required = true)]
    read_at: Option<i64>,
}

impl From<CorePart> for LessonPart {
    fn from(of: CorePart) -> Self {
        Self {
            slug: of.slug,
            title: of.title,
            overview: of.overview,
            minutes: of.minutes,
            read: of.read_at.is_some(),
            read_at: of.read_at,
        }
    }
}

/// A topic's lesson: its wiki pages.
#[derive(Serialize, ToSchema)]
pub(crate) struct PathLesson {
    /// The topic's overview, then its other pages by their `order`. Empty for a topic with no
    /// page.
    parts: Vec<LessonPart>,
    /// The read time of the whole lesson in minutes: all its words over 200 a minute, at least 1;
    /// 0 when there is no page.
    minutes: u32,
    /// The lesson has a page and every page is marked read.
    read: bool,
}

impl From<CoreLesson> for PathLesson {
    fn from(of: CoreLesson) -> Self {
        Self {
            parts: of.parts.into_iter().map(Into::into).collect(),
            minutes: of.minutes,
            read: of.read,
        }
    }
}

/// A problem of a topic, with the user's status.
#[derive(Serialize, ToSchema)]
pub(crate) struct PathProblem {
    slug: String,
    title: String,
    difficulty: Difficulty,
    status: Status,
    /// `status` is `solved`.
    solved: bool,
    /// The user hides topics until a problem is solved (the setting `blind`), and this one is
    /// not: it is listed under its topic all the same, so a door that hides topics does not show
    /// it here, or names no topic beside it (the rule of `topics_hidden` in `GET /api/problems`).
    topics_hidden: bool,
}

/// A topic of the path.
#[derive(Serialize, ToSchema)]
pub(crate) struct PathItem {
    /// Its place on the path, from 1.
    number: u32,
    /// The topic's name as a slug, unique on the path: the address of its lesson.
    slug: String,
    name: String,
    /// The heading it is listed under (`Core patterns`); null when the path has no groups.
    /// The topics of a group are next to each other.
    #[schema(required = true)]
    group: Option<String>,
    /// The topics it comes after, all of them before it on the path.
    builds_on: Vec<PathTopicRef>,
    lesson: PathLesson,
    /// Every problem whose main topic (the first of its `topics`) this is, in pack order. A
    /// problem is on one topic at most.
    problems: Vec<PathProblem>,
    /// How many of `problems` are solved.
    solved: usize,
    /// How many problems there are: the length of `problems`.
    total: usize,
    /// How many cards the topic's deck has (`GET /api/decks/{subject}/{topic}`); 0 without one.
    cards: usize,
    /// How many of them are known: their last answer was right ("6 of 14 known").
    known: usize,
    /// How many of them are due: their day has come, or their last answer was wrong.
    due: usize,
    state: TopicState,
}

impl From<PathTopic> for PathItem {
    fn from(of: PathTopic) -> Self {
        let total = of.problems.len();
        Self {
            number: of.number,
            slug: of.slug,
            name: of.name,
            group: of.group,
            builds_on: of.builds_on.into_iter().map(Into::into).collect(),
            lesson: of.lesson.into(),
            problems: of
                .problems
                .into_iter()
                .map(|problem| {
                    let status = Status::from(problem.status);
                    PathProblem {
                        slug: problem.slug,
                        title: problem.title,
                        difficulty: problem.difficulty.into(),
                        solved: matches!(status, Status::Solved),
                        status,
                        topics_hidden: problem.topics_hidden,
                    }
                })
                .collect(),
            solved: of.solved,
            total,
            cards: of.cards,
            known: of.known,
            due: of.due,
            state: of.state.into(),
        }
    }
}

/// The learning path of a subject.
#[derive(Serialize, ToSchema)]
pub(crate) struct Path {
    /// The subject whose path it is: its topics, their lessons (its wiki pages) and their problems
    /// (its packs') are all of it.
    subject: Subject,
    /// The topics in the order to learn them, as the pack lists them. Empty when no pack of the
    /// subject has a path.
    topics: Vec<PathItem>,
    /// The `slug` of the current topic: the topic in progress that was worked on last, else the
    /// first not started in the path's order; null when every topic is done, or there is none.
    /// A topic is worked on when a part of its lesson is marked read, one of its `problems` is
    /// run or submitted or has its draft saved, or a card of its deck is answered; the first on
    /// the path wins a tie.
    #[schema(required = true)]
    current: Option<String>,
    /// How many topics are done.
    done: usize,
    /// How many topics there are.
    total: usize,
}

impl From<LearningPath> for Path {
    fn from(of: LearningPath) -> Self {
        let current = of.current.map(|at| of.topics[at].slug.clone());
        let done = of
            .topics
            .iter()
            .filter(|t| t.state == CoreState::Done)
            .count();
        let total = of.topics.len();
        Self {
            subject: of.subject.into(),
            topics: of.topics.into_iter().map(Into::into).collect(),
            current,
            done,
            total,
        }
    }
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct PathQuery {
    /// The subject whose path to see; `algorithms` when left out. One no installed pack teaches is
    /// 404 `unknown_subject`.
    subject: Option<Subject>,
}

#[utoipa::path(
    get, path = "/api/path", operation_id = "getPath", tag = "path",
    summary = "See the learning path of a subject: its topics in order, with each lesson, its problems and your progress",
    params(PathQuery),
    responses((status = 200, description = "The learning path", body = Path), Failures),
)]
pub(crate) async fn get_path(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<PathQuery>,
) -> Result<Json<Path>, ApiError> {
    let path = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = chosen(&catalog, query.subject)?;
            app.store(|store| catalog.path(store, subject))
        })
        .await?;
    Ok(Json(path.into()))
}
