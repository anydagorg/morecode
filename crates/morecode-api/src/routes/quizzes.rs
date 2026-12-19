//! Quizzes (S8): the list with the best scores, one quiz's questions, one answer checked, and an
//! attempt scored and kept. A quiz changes no topic's state and is not in the review queue.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use morecode_core::catalog::{
    AnswerError, Checked, PackQuiz, QuizSummary as CoreSummary, TakeError, Taken,
};
use morecode_core::store::{PASS_PERCENT, QuizAttempt};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::subjects::{Subject, chosen};
use crate::error::{ApiError, ApiJson, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

impl From<AnswerError> for ApiError {
    fn from(error: AnswerError) -> Self {
        let message = error.to_string();
        match error {
            AnswerError::UnknownQuiz(_) => Self::not_found("unknown_quiz", message),
            _ => Self::refused("invalid_answers", message),
        }
    }
}

impl From<TakeError> for ApiError {
    fn from(error: TakeError) -> Self {
        match error {
            TakeError::Answers(error) => error.into(),
            TakeError::Store(error) => error.into(),
        }
    }
}

fn unknown_quiz(slug: &str) -> ApiError {
    AnswerError::UnknownQuiz(slug.to_owned()).into()
}

/// An attempt's score.
#[derive(Serialize, ToSchema)]
pub(crate) struct Score {
    /// How many questions were answered right.
    score: u32,
    /// How many questions the quiz had.
    questions: u32,
    /// Whether it passed: 80 % or more right, 8 of 10.
    passed: bool,
    /// When it was taken, in milliseconds since the Unix epoch.
    taken_at: i64,
}

impl From<&QuizAttempt> for Score {
    fn from(of: &QuizAttempt) -> Self {
        Self {
            score: of.score,
            questions: of.questions,
            passed: of.passed(),
            taken_at: of.taken_at,
        }
    }
}

/// A quiz as a list shows it, with the user's attempts at it.
#[derive(Serialize, ToSchema)]
pub(crate) struct QuizSummary {
    slug: String,
    pack: String,
    /// What its pack teaches.
    subject: Subject,
    title: String,
    /// The topic it is on, as the subject's learning path names it.
    topic: String,
    /// How many questions it has.
    question_count: u32,
    /// The lesson part it belongs to: the wiki page's slug every one of its questions links to;
    /// null when one links to no page, or two to different ones. A lesson's part offers it.
    #[schema(required = true)]
    part: Option<String>,
    /// How many times it was taken to the end.
    attempts: u32,
    /// The best attempt: the most right for its number of questions, the first of equals; null
    /// when it was never taken.
    best: Option<Score>,
    /// Whether the best attempt passed.
    passed: bool,
    /// The share of right answers, in percent, at which it passes: 80.
    pass_percent: u32,
}

impl From<CoreSummary> for QuizSummary {
    fn from(of: CoreSummary) -> Self {
        let passed = of.passed();
        Self {
            slug: of.slug,
            pack: of.pack,
            subject: of.subject.into(),
            title: of.title,
            topic: of.topic,
            question_count: of.questions,
            part: of.part,
            attempts: of.record.as_ref().map_or(0, |record| record.attempts),
            best: of.record.as_ref().map(|record| Score::from(&record.best)),
            passed,
            pass_percent: PASS_PERCENT,
        }
    }
}

/// One question as it is asked, without its answer.
#[derive(Serialize, ToSchema)]
pub(crate) struct QuizQuestion {
    /// Its place in the quiz, from 1.
    number: u32,
    /// What is asked, in Markdown.
    question: String,
    /// The choices in the order to show them, in Markdown; an answer names one by its index, from
    /// 0.
    choices: Vec<String>,
}

/// A quiz to take: its questions without their answers, which `check` and `attempts` give.
#[derive(Serialize, ToSchema)]
pub(crate) struct Quiz {
    #[serde(flatten)]
    summary: QuizSummary,
    questions: Vec<QuizQuestion>,
}

impl Quiz {
    fn new(quiz: &PackQuiz, summary: CoreSummary) -> Self {
        Self {
            summary: summary.into(),
            questions: (1..)
                .zip(&quiz.questions)
                .map(|(number, question)| QuizQuestion {
                    number,
                    question: question.question.clone(),
                    choices: question.choices.iter().map(|c| c.text.clone()).collect(),
                })
                .collect(),
        }
    }
}

/// One question, checked.
#[derive(Serialize, ToSchema)]
pub(crate) struct CheckedAnswer {
    /// The question, from 1.
    number: u32,
    /// The choice picked, from 0.
    choice: u32,
    /// The right choice, from 0.
    answer: u32,
    /// Whether the choice picked is the right one.
    right: bool,
    /// Why the right choice is right, in Markdown.
    why: String,
    /// The lesson part it links to: a wiki page's slug (`GET /api/wiki/{slug}`) with an optional
    /// `#section`; null when there is none.
    part: Option<String>,
}

impl CheckedAnswer {
    fn new(number: u32, of: Checked) -> Self {
        Self {
            number,
            choice: of.chosen,
            answer: of.answer,
            right: of.right(),
            why: of.why,
            part: of.part,
        }
    }
}

/// An attempt, scored and kept.
#[derive(Serialize, ToSchema)]
pub(crate) struct QuizResult {
    /// The quiz with this attempt counted: its attempts, best score and whether it is passed.
    quiz: QuizSummary,
    /// This attempt's score.
    attempt: Score,
    /// Whether this attempt beat every earlier one; false on the first.
    new_best: bool,
    /// Each question, checked, in order.
    results: Vec<CheckedAnswer>,
}

impl From<Taken> for QuizResult {
    fn from(of: Taken) -> Self {
        Self {
            attempt: Score::from(&of.attempt),
            quiz: of.quiz.into(),
            new_best: of.new_best,
            results: (1..)
                .zip(of.results)
                .map(|(number, checked)| CheckedAnswer::new(number, checked))
                .collect(),
        }
    }
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct QuizFilter {
    /// Only the quizzes of this subject; every subject's when left out. One no installed pack
    /// teaches is 404 `unknown_subject`.
    subject: Option<Subject>,
    /// Only the quizzes on this topic, named in any case.
    topic: Option<String>,
}

#[utoipa::path(
    get, path = "/api/quizzes", operation_id = "listQuizzes", tag = "quizzes",
    summary = "List the quizzes, with your best score on each and whether it is passed",
    params(QuizFilter),
    responses((status = 200, description = "Subject by subject, topic by topic in the learning path's order", body = Vec<QuizSummary>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(filter): ApiQuery<QuizFilter>,
) -> Result<Json<Vec<QuizSummary>>, ApiError> {
    let found = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = match filter.subject {
                Some(subject) => Some(chosen(&catalog, Some(subject))?),
                None => None,
            };
            let quizzes =
                app.store(|store| catalog.quizzes(store, subject, filter.topic.as_deref()))?;
            Ok::<_, ApiError>(quizzes)
        })
        .await?;
    Ok(Json(found.into_iter().map(Into::into).collect()))
}

#[utoipa::path(
    get, path = "/api/quizzes/{slug}", operation_id = "getQuiz", tag = "quizzes",
    summary = "Read a quiz: its questions and their choices, without the answers",
    params(("slug" = String, Path)),
    responses((status = 200, description = "The quiz", body = Quiz), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Quiz>, ApiError> {
    let quiz = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let quiz = catalog.quiz(&slug).ok_or_else(|| unknown_quiz(&slug))?;
            let summary = app
                .store(|store| catalog.quiz_summary(store, &slug))?
                .ok_or_else(|| unknown_quiz(&slug))?;
            Ok::<_, ApiError>(Quiz::new(quiz, summary))
        })
        .await?;
    Ok(Json(quiz))
}

/// One answer to check.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct AnswerToCheck {
    /// The question, from 1.
    number: u32,
    /// The choice picked, from 0.
    choice: u32,
}

#[utoipa::path(
    post, path = "/api/quizzes/{slug}/check", operation_id = "checkQuizAnswer", tag = "quizzes",
    summary = "Check one answer as it is given: the right choice and why; nothing is kept",
    params(("slug" = String, Path)),
    request_body = AnswerToCheck,
    responses((status = 200, description = "The question, checked", body = CheckedAnswer), Failures),
)]
pub(crate) async fn check(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
    ApiJson(answer): ApiJson<AnswerToCheck>,
) -> Result<Json<CheckedAnswer>, ApiError> {
    let checked = state
        .blocking(move |app| {
            let checked = app
                .catalog()
                .check_answer(&slug, answer.number, answer.choice)?;
            Ok::<_, ApiError>(CheckedAnswer::new(answer.number, checked))
        })
        .await?;
    Ok(Json(checked))
}

/// An attempt: the choice picked for each question.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewAttempt {
    /// One per question, in the quiz's order: the index of the choice picked, from 0.
    answers: Vec<u32>,
}

#[utoipa::path(
    post, path = "/api/quizzes/{slug}/attempts", operation_id = "submitQuizAttempt",
    tag = "quizzes",
    summary = "Submit an attempt at a quiz: every question answered; it is scored and kept",
    params(("slug" = String, Path)),
    request_body = NewAttempt,
    responses((status = 201, description = "The score, each question checked, and the best score", body = QuizResult), Failures),
)]
pub(crate) async fn attempt(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
    ApiJson(attempt): ApiJson<NewAttempt>,
) -> Result<(StatusCode, Json<QuizResult>), ApiError> {
    let taken = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| catalog.take_quiz(store, &slug, &attempt.answers))
        })
        .await?;
    Ok((StatusCode::CREATED, Json(taken.into())))
}
