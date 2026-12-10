//! `progress`: per problem, its status, star, best submission, when it was solved and time spent.
//! The rules that change it live in the progress feature; this is storage only.

use rusqlite::{OptionalExtension, Row, params};

use super::Store;
use super::error::Result;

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
}
