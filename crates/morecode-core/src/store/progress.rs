//! `progress`: per problem, its status, star, best submission, when it was solved and time spent.
//! The rules that change it live in [`crate::progress`]; this is storage only.
//!
//! A feature changes one thing with one statement that names only the columns it owns, so two
//! connections cannot undo each other's changes: the star ([`Store::set_starred`]), the time
//! ([`Store::add_time_spent`]), and the status, best submission and `solved_at`
//! ([`Store::record_submission`]).

use rusqlite::{OptionalExtension, Row, Transaction, named_params, params};

use super::Store;
use super::error::Result;
use super::submissions::{CaseResult, NewSubmission, insert_in};

text_enum! {
    /// Where a problem stands.
    Status {
        Todo => "todo",
        Attempted => "attempted",
        Solved => "solved",
    }
}

/// The progress on one problem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Progress {
    pub slug: String,
    pub status: Status,
    pub starred: bool,
    pub best_submission: Option<i64>,
    /// Milliseconds since the Unix epoch.
    pub solved_at: Option<i64>,
    pub time_spent_ms: u64,
}

impl Progress {
    /// Nothing done yet.
    pub fn new(slug: impl Into<String>) -> Self {
        Self {
            slug: slug.into(),
            status: Status::Todo,
            starred: false,
            best_submission: None,
            solved_at: None,
            time_spent_ms: 0,
        }
    }
}

const COLUMNS: &str = "slug, status, starred, best_submission, solved_at, time_spent_ms";

/// What a recorded submission does to its problem's row. `starred` and `time_spent_ms` are not
/// named after `DO UPDATE SET`, so they are kept.
///
/// `:best` is the new submission's id when it solves the problem, else `NULL`. It replaces the
/// best one only when strictly faster, so a tie keeps the earlier submission; an untimed one
/// counts as slower than any timed one.
const RECORD: &str = "
INSERT INTO progress (slug, status, starred, best_submission, solved_at, time_spent_ms)
VALUES (:slug, :status, 0, :best, :solved_at, 0)
ON CONFLICT (slug) DO UPDATE SET
    status = CASE progress.status WHEN 'solved' THEN 'solved' ELSE excluded.status END,
    solved_at = coalesce(progress.solved_at, excluded.solved_at),
    best_submission = CASE
        WHEN excluded.best_submission IS NULL THEN progress.best_submission
        WHEN progress.best_submission IS NULL THEN excluded.best_submission
        WHEN coalesce(:runtime, 9223372036854775807)
             < coalesce((SELECT runtime_ns FROM submissions WHERE id = progress.best_submission),
                        9223372036854775807)
            THEN excluded.best_submission
        ELSE progress.best_submission
    END
RETURNING slug, status, starred, best_submission, solved_at, time_spent_ms";

/// Adds to the time spent, stopping at the largest number the column holds.
const ADD_TIME: &str = "
INSERT INTO progress (slug, status, starred, best_submission, solved_at, time_spent_ms)
VALUES (?1, 'todo', 0, NULL, NULL, ?2)
ON CONFLICT (slug) DO UPDATE SET time_spent_ms = CASE
    WHEN progress.time_spent_ms > 9223372036854775807 - excluded.time_spent_ms
        THEN 9223372036854775807
    ELSE progress.time_spent_ms + excluded.time_spent_ms
END
RETURNING time_spent_ms";

fn from_row(row: &Row<'_>) -> rusqlite::Result<Progress> {
    Ok(Progress {
        slug: row.get(0)?,
        status: row.get(1)?,
        starred: row.get(2)?,
        best_submission: row.get(3)?,
        solved_at: row.get(4)?,
        time_spent_ms: row.get(5)?,
    })
}

impl Store {
    /// The progress on `slug`, if anything was ever recorded.
    pub fn progress(&self, slug: &str) -> Result<Option<Progress>> {
        let mut stmt = self
            .conn
            .prepare_cached(&format!("SELECT {COLUMNS} FROM progress WHERE slug = ?1"))?;
        Ok(stmt.query_row([slug], from_row).optional()?)
    }

    /// The progress on every problem that has any, by slug.
    pub fn all_progress(&self) -> Result<Vec<Progress>> {
        let mut stmt = self
            .conn
            .prepare_cached(&format!("SELECT {COLUMNS} FROM progress ORDER BY slug"))?;
        let rows = stmt
            .query_map([], from_row)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// Write the whole row. `best_submission` must name a recorded submission.
    ///
    /// It overwrites every column, so a value read earlier can undo what another connection did
    /// since: change one thing with the targeted functions instead.
    pub fn save_progress(&self, progress: &Progress) -> Result<()> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "INSERT OR REPLACE INTO progress ({COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6)"
        ))?;
        stmt.execute(params![
            progress.slug,
            progress.status,
            progress.starred,
            progress.best_submission,
            progress.solved_at,
            progress.time_spent_ms,
        ])?;
        Ok(())
    }

    /// Star or unstar `slug`, creating its row if needed, without touching the other columns.
    pub fn set_starred(&self, slug: &str, starred: bool) -> Result<()> {
        let fresh = Progress {
            starred,
            ..Progress::new(slug)
        };
        let mut stmt = self.conn.prepare_cached(&format!(
            "INSERT INTO progress ({COLUMNS}) VALUES (?1, ?2, ?3, ?4, ?5, ?6) \
             ON CONFLICT (slug) DO UPDATE SET starred = excluded.starred"
        ))?;
        stmt.execute(params![
            fresh.slug,
            fresh.status,
            fresh.starred,
            fresh.best_submission,
            fresh.solved_at,
            fresh.time_spent_ms,
        ])?;
        Ok(())
    }

    /// Record a submission with its cases and apply it to its problem's progress, all in **one
    /// transaction**; returns the submission's id and the progress it left.
    ///
    /// Every submission makes the problem at least [`Status::Attempted`]. One that `solves` it
    /// also makes it [`Status::Solved`], sets `solved_at` the first time, and becomes
    /// `best_submission` when it is the first or strictly faster than the best so far (a timed one
    /// beats an untimed one). A status never goes back. The star and the time spent are kept.
    pub fn record_submission(
        &self,
        new: &NewSubmission,
        cases: &[CaseResult],
        solves: bool,
    ) -> Result<(i64, Progress)> {
        let tx = self.write()?;
        // Read after the lock is taken, so times follow the order of the writes.
        let now = self.now_ms();
        let id = insert_in(&tx, new, cases, now)?;
        let progress = apply(&tx, new, id, solves, now)?;
        tx.commit()?;
        Ok((id, progress))
    }

    /// Add `ms` to the time spent on `slug`, creating its row if needed, without touching the
    /// other columns; returns the total, which stops at `i64::MAX`.
    pub fn add_time_spent(&self, slug: &str, ms: u64) -> Result<u64> {
        let ms = i64::try_from(ms).unwrap_or(i64::MAX);
        let mut stmt = self.conn.prepare_cached(ADD_TIME)?;
        Ok(stmt.query_row(params![slug, ms], |row| row.get(0))?)
    }

    /// The slugs of the starred problems, by slug.
    pub fn starred(&self) -> Result<Vec<String>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT slug FROM progress WHERE starred = 1 ORDER BY slug")?;
        let rows = stmt
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }
}

fn apply(
    tx: &Transaction<'_>,
    new: &NewSubmission,
    id: i64,
    solves: bool,
    now: i64,
) -> Result<Progress> {
    let status = if solves {
        Status::Solved
    } else {
        Status::Attempted
    };
    let mut stmt = tx.prepare_cached(RECORD)?;
    let progress = stmt.query_row(
        named_params! {
            ":slug": new.slug,
            ":status": status,
            ":best": solves.then_some(id),
            ":solved_at": solves.then_some(now),
            ":runtime": new.runtime_ns,
        },
        from_row,
    )?;
    Ok(progress)
}
