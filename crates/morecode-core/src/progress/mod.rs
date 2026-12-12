//! What the user has done: drafts, stars, status, history, their own test cases and time spent.
//!
//! The rules live here and the SQL in [`crate::store`]. A problem is named by its slug, and
//! nothing here asks whether a pack still has it: progress is kept for a problem that disappears.
//! The functions that need the problem itself (its starter code or signature) take the
//! [`Catalog`](crate::catalog::Catalog) or the [`Problem`](morecode_judge::pack::Problem). See
//! `docs/architecture/core.md`.

mod cases;

use crate::catalog::{Catalog, CatalogError};
use crate::store::{
    CaseResult, Mode, NewSubmission, Progress, Result, SolveTime, Store, Submission,
};

pub use cases::{
    CaseError, CaseSource, RunCase, RunCases, SkippedCase, add_case, custom_cases, delete_case,
    keep_case, run_cases,
};

/// The verdict that passes, of a submission and of one case, as the judge names it.
pub const ACCEPTED: &str = "accepted";

/// The language of drafts. The only one in wave 1.
pub const LANGUAGE: &str = "python";

/// Whether this submission solves its problem: a Submit that was accepted. A Run never does, as
/// it tries only some of the cases.
pub fn solves(new: &NewSubmission) -> bool {
    new.mode == Mode::Submit && new.verdict == ACCEPTED
}

/// A recorded submission's id, and the progress it left on its problem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Recorded {
    pub id: i64,
    pub progress: Progress,
}

/// Record a finished Run or Submit with the result of each case, and apply it to the progress,
/// in one transaction.
///
/// The problem becomes attempted, or solved by an accepted Submit; it never goes back. The best
/// submission is the fastest accepted Submit: the earlier one wins a tie, and a timed one beats
/// an untimed one.
pub fn record_submission(
    store: &Store,
    new: &NewSubmission,
    cases: &[CaseResult],
) -> Result<Recorded> {
    let (id, progress) = store.record_submission(new, cases, solves(new))?;
    Ok(Recorded { id, progress })
}

/// The progress on `slug`; a problem never touched is not started.
pub fn of(store: &Store, slug: &str) -> Result<Progress> {
    Ok(store.progress(slug)?.unwrap_or_else(|| Progress::new(slug)))
}

/// A submission with its code, and the result of each case in the order they ran.
#[derive(Debug, Clone, PartialEq)]
pub struct SubmissionDetail {
    pub submission: Submission,
    pub cases: Vec<CaseResult>,
}

/// Past Runs and Submits, newest first: of `slug`, or of every problem; at most `limit`.
pub fn history(store: &Store, slug: Option<&str>, limit: Option<u32>) -> Result<Vec<Submission>> {
    store.submissions(slug, limit)
}

/// Every solve time of a problem, oldest first, with the best one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SolveTimes {
    /// The accepted Submits that carried a time, in the order they were recorded.
    pub times: Vec<SolveTime>,
    /// The smallest time; on a tie, the earliest. `None` when no submission carried one.
    pub best: Option<SolveTime>,
}

/// How long each accepted Submit of `slug` took, oldest first, and the best one.
///
/// A submission without a time adds none, and a Run or a verdict that is not Accepted stores no
/// time at all: the store keeps a solve time only for an accepted Submit.
pub fn solve_times(store: &Store, slug: &str) -> Result<SolveTimes> {
    let times = store.solve_times(slug)?;
    let best = times
        .iter()
        .min_by_key(|time| (time.seconds, time.submission))
        .cloned();
    Ok(SolveTimes { times, best })
}

/// One Run or Submit with its code and cases.
pub fn submission(store: &Store, id: i64) -> Result<Option<SubmissionDetail>> {
    let Some(submission) = store.submission(id)? else {
        return Ok(None);
    };
    // Written with the submission and never changed, so two reads agree.
    let cases = store.submission_cases(id)?;
    Ok(Some(SubmissionDetail { submission, cases }))
}

/// Star `slug`, or take the star away.
pub fn set_star(store: &Store, slug: &str, starred: bool) -> Result<()> {
    store.set_starred(slug, starred)
}

/// The slugs of the starred problems, by slug.
pub fn starred(store: &Store) -> Result<Vec<String>> {
    store.starred()
}

/// What the editor shows for a problem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EditorCode {
    pub code: String,
    /// When the draft was saved, in milliseconds since the Unix epoch; `None` when this is the
    /// problem's starter code.
    pub saved_at: Option<i64>,
}

/// Keep `code` as the draft of `slug`. It changes no status.
pub fn save_draft(store: &Store, slug: &str, code: &str) -> Result<()> {
    store.save_draft(slug, LANGUAGE, code)
}

/// The saved draft of `slug`, else its starter code; `None` when there is neither.
pub fn load_draft(
    store: &Store,
    catalog: &Catalog,
    slug: &str,
) -> std::result::Result<Option<EditorCode>, CatalogError> {
    if let Some(draft) = store.draft(slug, LANGUAGE)? {
        return Ok(Some(EditorCode {
            code: draft.code,
            saved_at: Some(draft.updated_at),
        }));
    }
    Ok(catalog.problem(slug)?.map(|problem| EditorCode {
        code: problem.starter,
        saved_at: None,
    }))
}

/// Throw the draft of `slug` away and return the starter code. `None`, keeping the draft, when no
/// pack has the problem: there would be nothing to go back to.
pub fn reset_draft(
    store: &Store,
    catalog: &Catalog,
    slug: &str,
) -> std::result::Result<Option<String>, CatalogError> {
    let Some(problem) = catalog.problem(slug)? else {
        return Ok(None);
    };
    store.delete_draft(slug, LANGUAGE)?;
    Ok(Some(problem.starter))
}

/// Add time from the workspace timer to `slug`; returns the total in whole seconds. It only
/// grows, and stops at the largest total the store holds instead of wrapping.
pub fn add_time_spent(store: &Store, slug: &str, seconds: u64) -> Result<u64> {
    let ms = store.add_time_spent(slug, seconds.saturating_mul(1_000))?;
    Ok(ms / 1_000)
}

/// The time spent on `slug`, in whole seconds.
pub fn time_spent(store: &Store, slug: &str) -> Result<u64> {
    Ok(of(store, slug)?.time_spent_ms / 1_000)
}
