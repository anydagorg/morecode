//! The review queue: solved problems come back after a while, and later each time they are solved
//! cleanly. The rule is in [`rule`] and the SQL in [`crate::store`]; here they meet. See
//! `docs/architecture/core.md`.

pub mod rule;

use std::cmp::Reverse;
use std::collections::HashSet;

use crate::cards::{self, DeckSummary};
use crate::catalog::{Catalog, CatalogError, ProblemSummary, SearchQuery};
use crate::progress::{EditorCode, LANGUAGE, load_draft};
use crate::store::{Date, DateChoice, Happened, NotRun, Store, StoreError, fold};

pub use rule::{IfPassed, Review, Solve, Standing, Struggle};

/// A date is set at most this many days from today: about ten years.
pub const MAX_DAYS: i64 = 3650;

/// Why a request about a review is refused.
#[derive(Debug, thiserror::Error)]
pub enum ReviewError {
    #[error("there is no problem `{0}`")]
    UnknownProblem(String),
    /// Only a solved problem comes back.
    #[error("`{0}` is not solved yet: a problem comes back for review once it is")]
    NotSolved(String),
    #[error("{0}")]
    InvalidDate(String),
    #[error("there is no submission {id} of `{slug}`")]
    UnknownSubmission { slug: String, id: i64 },
    #[error("there is no code that was not run {id} of `{slug}`")]
    UnknownNotRun { slug: String, id: i64 },
    #[error(transparent)]
    Catalog(#[from] CatalogError),
}

impl From<StoreError> for ReviewError {
    fn from(error: StoreError) -> Self {
        Self::Catalog(error.into())
    }
}

type Result<T, E = ReviewError> = std::result::Result<T, E>;

/// A problem as the list gives it, and where its review stands.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProblemReview {
    pub problem: ProblemSummary,
    pub review: Review,
}

/// Every problem that has a date, in two parts that follow one another (the longest overdue first,
/// then by difficulty and title), and the mastered ones, which have none.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Queue {
    /// To review today: at most [`rule::A_DAY`], less the reviews done today.
    pub today: Vec<ProblemReview>,
    /// All the others, with those that are due and wait for another day first.
    pub coming: Vec<ProblemReview>,
    /// The mastered problems, the last to be mastered first, then by title. They have no date.
    pub mastered: Vec<ProblemReview>,
    /// The decks with a card due, of every subject, the most overdue first
    /// ([`cards::due_decks`]). Each is one row of today's queue, however many cards it has due
    /// (S11, S12); there is no limit of five on them.
    pub decks: Vec<DeckSummary>,
}

/// One row of today's queue: a problem to solve again, or a deck with cards due.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Due<'a> {
    Problem(&'a ProblemReview),
    Deck(&'a DeckSummary),
}

impl Queue {
    /// Today's queue, problems and decks in one (S11): `today` and `decks` merged by how overdue
    /// each is, the most first, a problem before a deck on the same day. Each list keeps its own
    /// order. The Review badge counts these rows, a deck once (S12).
    pub fn due(&self) -> Vec<Due<'_>> {
        let mut rows = Vec::with_capacity(self.today.len() + self.decks.len());
        let mut problems = self.today.iter().peekable();
        let mut decks = self.decks.iter().peekable();
        loop {
            let next = match (problems.peek(), decks.peek()) {
                (Some(problem), Some(deck))
                    if deck.due_days.unwrap_or(0) < problem.review.days.unwrap_or(0) =>
                {
                    decks.next().map(Due::Deck)
                }
                (Some(_), _) => problems.next().map(Due::Problem),
                (None, Some(_)) => decks.next().map(Due::Deck),
                (None, None) => None,
            };
            let Some(next) = next else { break };
            rows.push(next);
        }
        rows
    }
}

/// What is due today and what comes. A problem that left its pack is in neither.
pub fn queue(store: &Store, catalog: &Catalog) -> Result<Queue> {
    let today = store.local_today()?;
    let histories = store.review_histories()?;
    let reviews: Vec<(ProblemSummary, Review)> = catalog
        .search(store, &SearchQuery::default())?
        .into_iter()
        .filter_map(|problem| {
            let history = histories.get(&problem.slug)?;
            let review = rule::review(history, problem.difficulty, today);
            Some((problem, review))
        })
        .collect();
    // Copied out, not taken out: the review that mastered a problem today is one of today's reviews
    // done, which `rule::queue` counts against the five. It lists only what has a date.
    let mut mastered: Vec<_> = reviews
        .iter()
        .filter(|(_, review)| review.standing == Standing::Finished)
        .cloned()
        .collect();
    let (today, coming) = rule::queue(reviews, today, |problem: &ProblemSummary| {
        (problem.difficulty, fold(&problem.title))
    });
    mastered.sort_by_cached_key(|(problem, review)| {
        (Reverse(review.mastered_on), fold(&problem.title))
    });
    let list = |found: Vec<(ProblemSummary, Review)>| {
        found
            .into_iter()
            .map(|(problem, review)| ProblemReview { problem, review })
            .collect()
    };
    Ok(Queue {
        today: list(today),
        coming: list(coming),
        mastered: list(mastered),
        decks: cards::due_decks(store, catalog)?,
    })
}

/// The problems whose day has come, whether among today's five or not. Hidden topics hide again on
/// these ([`crate::store::Store::blind`]).
pub fn due(store: &Store) -> Result<HashSet<String>, StoreError> {
    let histories = store.review_histories()?;
    if histories.is_empty() {
        return Ok(HashSet::new());
    }
    let today = store.local_today()?;
    Ok(store
        .problems()?
        .into_iter()
        .filter(|problem| {
            histories.get(&problem.slug).is_some_and(|history| {
                rule::review(history, problem.difficulty, today).standing == Standing::Due
            })
        })
        .map(|problem| problem.slug)
        .collect())
}

/// The review of one problem.
pub fn of(store: &Store, catalog: &Catalog, slug: &str) -> Result<ProblemReview> {
    let problem = catalog
        .summary(store, slug)?
        .ok_or_else(|| ReviewError::UnknownProblem(slug.to_owned()))?;
    let review = rule::review(
        &store.review_history(slug)?,
        problem.difficulty,
        store.local_today()?,
    );
    Ok(ProblemReview { problem, review })
}

/// Reads what a user writes for a date: a number of days from today (`3d`), a day
/// (`2027-01-04`), `never`, or `auto` for what the rule says.
fn choice(text: &str, today: Date) -> Result<DateChoice> {
    let refused = |why: &str| Err(ReviewError::InvalidDate(format!("`{text}` {why}")));
    let day = match text {
        "never" => return Ok(DateChoice::Never),
        "auto" => return Ok(DateChoice::Auto),
        _ => match text.strip_suffix('d').map(str::parse::<u32>) {
            Some(Ok(days)) if i64::from(days) <= MAX_DAYS => today.plus_days(days.into()),
            Some(Ok(_)) => return refused("is over ten years away"),
            _ => match Date::parse(text) {
                Some(day) => day,
                None => {
                    return refused(
                        "is no date: give a number of days such as `3d`, a day such as \
                         `2027-01-04`, `never` or `auto`",
                    );
                }
            },
        },
    };
    match day.days_since(today) {
        ..0 => refused("is in the past"),
        0..=MAX_DAYS => Ok(DateChoice::Day(day)),
        _ => refused("is over ten years away"),
    }
}

/// Set the date of a solved problem by hand; `text` is as [`choice`] reads it. It holds until the
/// next solve, and never until it is changed.
pub fn set_date(store: &Store, catalog: &Catalog, slug: &str, text: &str) -> Result<ProblemReview> {
    let before = of(store, catalog, slug)?;
    let Some(last) = before.review.last else {
        return Err(ReviewError::NotSolved(slug.to_owned()));
    };
    let today = store.local_today()?;
    let choice = choice(text.trim(), today)?;
    if choice == DateChoice::Day(today) && last.when.day >= today {
        // Only the first solve of a day counts, so it would stay due until midnight.
        return Err(ReviewError::InvalidDate(format!(
            "`{slug}` was solved today already: the next review is tomorrow at the earliest"
        )));
    }
    store.set_review_date(slug, choice)?;
    of(store, catalog, slug)
}

/// What starting a review did, and what the editor shows now.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Started {
    /// Whether this call started it. Else it is not due or was started before, and nothing has
    /// changed.
    pub started: bool,
    /// Where the draft is kept, if it was never run.
    pub kept: Option<i64>,
    pub review: ProblemReview,
    pub draft: EditorCode,
}

/// Start the review of a problem that is due, with an empty editor; once for each review, however
/// often it is called.
pub fn start(store: &Store, catalog: &Catalog, slug: &str) -> Result<Started> {
    let unknown = || ReviewError::UnknownProblem(slug.to_owned());
    let problem = catalog.summary(store, slug)?.ok_or_else(unknown)?;
    let starter = catalog.problem(slug)?.ok_or_else(unknown)?.starter;
    let started = store.start_review(slug, LANGUAGE, &starter, |history, today| {
        let review = rule::review(history, problem.difficulty, today);
        review.standing == Standing::Due && review.started_at.is_none()
    })?;
    Ok(Started {
        started: started.is_some(),
        kept: started.and_then(|started| started.kept),
        review: of(store, catalog, slug)?,
        draft: load_draft(store, catalog, slug)?.ok_or_else(unknown)?,
    })
}

/// What the user opened.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Opened {
    Hint,
    Solution,
    /// The code of this submission.
    Submission(i64),
    /// This code that was never run.
    NotRun(i64),
}

/// Note that something of a problem was opened: before it is accepted, that may make the solve a
/// struggle.
pub fn note_opened(store: &Store, slug: &str, opened: Opened) -> Result<()> {
    let (what, made_at) = match opened {
        Opened::Hint => (Happened::Hint, None),
        Opened::Solution => (Happened::Solution, None),
        Opened::Submission(id) => {
            let submission = store
                .submission(id)?
                .filter(|submission| submission.slug == slug)
                .ok_or_else(|| ReviewError::UnknownSubmission {
                    slug: slug.to_owned(),
                    id,
                })?;
            (Happened::Submission, Some(submission.created_at))
        }
        Opened::NotRun(id) => {
            let code = store
                .not_run(id)?
                .filter(|code| code.slug == slug)
                .ok_or_else(|| ReviewError::UnknownNotRun {
                    slug: slug.to_owned(),
                    id,
                })?;
            (Happened::Submission, Some(code.created_at))
        }
    };
    store.note_opened(slug, what, made_at)?;
    Ok(())
}

/// Keep `code` as the draft of `slug`, first keeping the one it replaces if that was never run.
/// Returns where that is.
pub fn replace_draft(
    store: &Store,
    catalog: &Catalog,
    slug: &str,
    code: &str,
) -> Result<Option<i64>> {
    let problem = catalog
        .problem(slug)?
        .ok_or_else(|| ReviewError::UnknownProblem(slug.to_owned()))?;
    Ok(store.save_draft_keeping(slug, LANGUAGE, code, &problem.starter)?)
}

/// The code of `slug`, or of every problem, that was never run, newest first; at most `limit`.
pub fn not_run(store: &Store, slug: Option<&str>, limit: Option<u32>) -> Result<Vec<NotRun>> {
    Ok(store.not_run_of(slug, limit)?)
}
