//! What was done on each day, and the streak.

use axum::Json;
use axum::extract::State;
use morecode_core::activity::{self, Activity as CoreActivity, DEFAULT_WEEKS};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use crate::error::{ApiError, ApiQuery, Failures};
use crate::state::AppState;

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Weeks {
    /// How many weeks, 1 to 53; 16 when left out.
    #[param(minimum = 1, maximum = 53)]
    weeks: Option<u32>,
}

/// The last weeks, a day at a time, and the streak.
#[derive(Serialize, ToSchema)]
pub(crate) struct Activity {
    /// One for each day of the weeks asked for (7 a week), oldest first; the last one is today.
    days: Vec<Day>,
    streak: Streak,
}

/// What was done on one day.
#[derive(Serialize, ToSchema)]
pub(crate) struct Day {
    /// The user's local day, as `YYYY-MM-DD`.
    date: String,
    /// Problems solved: an accepted Submit of a problem not solved before.
    solved: usize,
    /// Reviews done: an accepted Submit of a problem that was due, as `GET /api/reviews` counts it.
    reviewed: usize,
    /// Lessons read: the lessons marked read that day.
    read: usize,
    /// Cards answered, right or wrong: each once a day, however often it came back.
    cards: usize,
    /// Quizzes taken to the end: each once a day, however often it was taken.
    quizzes: usize,
    /// How much was done, for a heat map: one for each solve, review, lesson and quiz, and one for
    /// every ten cards or part of ten. 0 only when nothing was done.
    amount: usize,
}

/// The run of days with at least one thing done.
#[derive(Serialize, ToSchema)]
pub(crate) struct Streak {
    /// The days of the run that reaches today, or yesterday while today has nothing yet: one more
    /// today keeps it until midnight. 0 when it reached neither.
    current: u32,
    /// The longest run there ever was, counted over every day, not only those listed. Never less
    /// than `current`.
    longest: u32,
    /// Something was done today.
    today_done: bool,
}

impl From<CoreActivity> for Activity {
    fn from(of: CoreActivity) -> Self {
        Self {
            days: of
                .days
                .into_iter()
                .map(|day| Day {
                    date: day.date.to_string(),
                    solved: day.counts.solved,
                    reviewed: day.counts.reviewed,
                    read: day.counts.read,
                    cards: day.counts.cards,
                    quizzes: day.counts.quizzes,
                    amount: day.counts.amount(),
                })
                .collect(),
            streak: Streak {
                current: of.streak.current,
                longest: of.streak.longest,
                today_done: of.streak.today_done,
            },
        }
    }
}

#[utoipa::path(
    get, path = "/api/activity", operation_id = "getActivity", tag = "progress",
    summary = "See what was done on each day, and the streak: problems solved, reviews done, \
               lessons read, cards answered and quizzes taken",
    description = "One entry for each of the last `weeks` weeks' days, oldest first, with its \
                   counts and how much they make, then the streak. A day counts what was done in any area. Days \
                   are the user's local days, as the review dates are.",
    params(Weeks),
    responses((status = 200, description = "The activity", body = Activity), Failures),
)]
pub(crate) async fn get_activity(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<Weeks>,
) -> Result<Json<Activity>, ApiError> {
    let weeks = query.weeks.unwrap_or(DEFAULT_WEEKS);
    let found = state
        .blocking(move |app| app.store(|store| activity::activity(store, weeks)))
        .await?;
    Ok(Json(found.into()))
}
