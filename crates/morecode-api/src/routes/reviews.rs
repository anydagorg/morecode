//! The review queue: when solved problems come back, and starting a review.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use morecode_core::reviews;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use super::problems::ProblemSummary;
use super::solving::Draft;
use crate::error::{ApiError, ApiJson, ApiPath, Failures};
use crate::state::AppState;

/// Where a problem stands: `unsolved` has no date yet, `coming` comes back on a later day, `due` is
/// one whose day has come, `finished` was solved cleanly at the last step, and `never` was told
/// not to come back.
#[derive(Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum ReviewState {
    Unsolved,
    Coming,
    Due,
    Finished,
    Never,
}

impl From<reviews::Standing> for ReviewState {
    fn from(of: reviews::Standing) -> Self {
        match of {
            reviews::Standing::Unsolved => Self::Unsolved,
            reviews::Standing::Coming => Self::Coming,
            reviews::Standing::Due => Self::Due,
            reviews::Standing::Finished => Self::Finished,
            reviews::Standing::Never => Self::Never,
        }
    }
}

/// Why a solve was not a clean one. Before it was accepted: `solution` or `hint` was opened,
/// `older_code` from before the review was, or `failed_submits`, two or more; or it was `slow`, over
/// 15, 30 or 45 minutes for Easy, Medium and Hard.
#[derive(Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum Struggle {
    Solution,
    Hint,
    OlderCode,
    FailedSubmits,
    Slow,
}

impl From<reviews::Struggle> for Struggle {
    fn from(of: reviews::Struggle) -> Self {
        match of {
            reviews::Struggle::Solution => Self::Solution,
            reviews::Struggle::Hint => Self::Hint,
            reviews::Struggle::OlderCode => Self::OlderCode,
            reviews::Struggle::FailedSubmits => Self::FailedSubmits,
            reviews::Struggle::Slow => Self::Slow,
        }
    }
}

/// When a problem comes back. Days are calendar days where the user is.
#[derive(Serialize, ToSchema)]
pub(crate) struct Review {
    problem: ProblemSummary,
    state: ReviewState,
    /// The day it comes back, as `2027-01-04`; `null` unless it is `coming` or `due`.
    #[schema(required = true)]
    day: Option<String>,
    /// How many days from today that is; negative when it is late.
    #[schema(required = true)]
    days: Option<i64>,
    /// The step it is on, as how many days that one waits: 3, 7, 21, 60 or 150. `null` before the
    /// first solve and past the last step. A date set by hand does not change it.
    #[schema(required = true)]
    step: Option<u32>,
    /// The day, or never, was set by hand.
    by_hand: bool,
    /// When the review that is going on was started, in milliseconds since the Unix epoch; `null`
    /// when none is.
    #[schema(required = true)]
    started_at: Option<i64>,
    /// When it was last solved: the first accepted Submit of that day.
    #[schema(required = true)]
    solved_at: Option<i64>,
    /// How long that took; `null` when it carried no time.
    #[schema(required = true)]
    solve_time_seconds: Option<u64>,
    /// Why that solve was a struggle, which brings the problem back in 3 days; empty for a clean
    /// one.
    struggles: Vec<Struggle>,
}

impl From<reviews::ProblemReview> for Review {
    fn from(reviews::ProblemReview { problem, review }: reviews::ProblemReview) -> Self {
        Self {
            problem: problem.into(),
            state: review.standing.into(),
            day: review.day.map(|day| day.to_string()),
            days: review.days,
            step: review.step,
            by_hand: review.by_hand,
            started_at: review.started_at,
            solved_at: review.last.as_ref().map(|last| last.when.at),
            solve_time_seconds: review.last.as_ref().and_then(|last| last.seconds),
            struggles: review
                .last
                .map(|last| last.struggles.into_iter().map(Into::into).collect())
                .unwrap_or_default(),
        }
    }
}

/// Every problem that has a date. Both lists go by day, the longest overdue first, then by
/// difficulty and title, and `coming` goes on where `today` ends.
#[derive(Serialize, ToSchema)]
pub(crate) struct Reviews {
    /// What to review today: at most five, less the reviews already done today.
    today: Vec<Review>,
    /// Every other one. Those that are due and wait for another day are first.
    coming: Vec<Review>,
}

#[utoipa::path(
    get, path = "/api/reviews", operation_id = "listReviews", tag = "reviews",
    summary = "List what to review today, and every coming date",
    responses((status = 200, description = "The reviews", body = Reviews), Failures),
)]
pub(crate) async fn list(State(state): State<AppState>) -> Result<Json<Reviews>, ApiError> {
    let queue = state
        .blocking(|app| {
            let catalog = app.catalog();
            app.store(|store| reviews::queue(store, &catalog))
        })
        .await?;
    Ok(Json(Reviews {
        today: queue.today.into_iter().map(Into::into).collect(),
        coming: queue.coming.into_iter().map(Into::into).collect(),
    }))
}

#[utoipa::path(
    get, path = "/api/reviews/{slug}", operation_id = "getReview", tag = "reviews",
    summary = "Read when a problem comes back",
    params(("slug" = String, Path)),
    responses((status = 200, description = "Its review", body = Review), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<Review>, ApiError> {
    let review = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| reviews::of(store, &catalog, &slug))
        })
        .await?;
    Ok(Json(review.into()))
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct ReviewDate {
    /// A number of days from today (`1d` is tomorrow), a day (`2027-01-04`), `never`, or `auto` to
    /// go back to the rule. A day holds until the next solve; never holds until it is changed.
    #[schema(example = "3d")]
    date: String,
}

#[utoipa::path(
    put, path = "/api/reviews/{slug}", operation_id = "setReviewDate", tag = "reviews",
    summary = "Set the day a solved problem comes back",
    params(("slug" = String, Path)),
    request_body = ReviewDate,
    responses((status = 200, description = "Its review", body = Review), Failures),
)]
pub(crate) async fn set_date(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
    ApiJson(body): ApiJson<ReviewDate>,
) -> Result<Json<Review>, ApiError> {
    let review = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| reviews::set_date(store, &catalog, &slug, &body.date))
        })
        .await?;
    Ok(Json(review.into()))
}

#[derive(Serialize, ToSchema)]
pub(crate) struct StartedReview {
    /// Whether this request started it and emptied the editor. `false` when the problem is not due
    /// or its review was started before: then nothing has changed.
    started: bool,
    /// The code that was in the draft and never run, by its id in `/api/not-run`; `null` when there
    /// was none to keep.
    #[schema(required = true)]
    not_run: Option<i64>,
    review: Review,
    /// What the editor holds now.
    draft: Draft,
}

#[utoipa::path(
    post, path = "/api/reviews/{slug}/start", operation_id = "startReview", tag = "reviews",
    summary = "Start the review of a problem that is due, with an empty editor",
    description = "Once for each review, so it can be sent each time a problem is opened. Code in \
                   the draft that was never run is kept in `/api/not-run`, and the draft goes back \
                   to the starter code.",
    params(("slug" = String, Path)),
    responses((status = 200, description = "What it did", body = StartedReview), Failures),
)]
pub(crate) async fn start(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
) -> Result<Json<StartedReview>, ApiError> {
    let started = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| reviews::start(store, &catalog, &slug))
        })
        .await?;
    Ok(Json(StartedReview {
        started: started.started,
        not_run: started.kept,
        review: started.review.into(),
        draft: started.draft.into(),
    }))
}

/// What can give a problem away.
#[derive(Clone, Copy, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum OpenedWhat {
    Hint,
    Solution,
    /// Earlier code: name it with `submission` or `not_run`.
    Submission,
}

#[derive(Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct Opened {
    what: OpenedWhat,
    /// Of `submission`: the id of the submission that was opened.
    submission: Option<i64>,
    /// Of `submission`: instead, the id of the code that was never run.
    not_run: Option<i64>,
}

impl TryFrom<Opened> for reviews::Opened {
    type Error = ApiError;

    fn try_from(body: Opened) -> Result<Self, ApiError> {
        match (body.what, body.submission, body.not_run) {
            (OpenedWhat::Hint, None, None) => Ok(Self::Hint),
            (OpenedWhat::Solution, None, None) => Ok(Self::Solution),
            (OpenedWhat::Submission, Some(id), None) => Ok(Self::Submission(id)),
            (OpenedWhat::Submission, None, Some(id)) => Ok(Self::NotRun(id)),
            (OpenedWhat::Submission, ..) => Err(ApiError::refused(
                "invalid_body",
                "`submission` needs the id of one: `submission` or `not_run`",
            )),
            _ => Err(ApiError::refused(
                "invalid_body",
                "only `submission` takes an id",
            )),
        }
    }
}

#[utoipa::path(
    post, path = "/api/reviews/{slug}/opened", operation_id = "noteOpened", tag = "reviews",
    summary = "Note that the user opened a hint, the solution or earlier code",
    description = "Before the problem is accepted, that can make the solve a struggle; after it, it \
                   changes nothing. It can be sent again for the same thing.",
    params(("slug" = String, Path)),
    request_body = Opened,
    responses((status = 204, description = "Noted"), Failures),
)]
pub(crate) async fn opened(
    State(state): State<AppState>,
    ApiPath(slug): ApiPath<String>,
    ApiJson(body): ApiJson<Opened>,
) -> Result<StatusCode, ApiError> {
    let opened = body.try_into()?;
    state
        .blocking(move |app| {
            app.require(&slug)?;
            app.store(|store| reviews::note_opened(store, &slug, opened))
        })
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
