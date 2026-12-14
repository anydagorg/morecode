//! `not_run`: code that was in the editor and never run, kept when something else took its place.
//! It is no submission: nothing counts it.

use rusqlite::{OptionalExtension, Row, params};

use super::Store;
use super::error::Result;

/// Code that was never run.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NotRun {
    pub id: i64,
    pub slug: String,
    pub language: String,
    pub code: String,
    /// When it was kept, in milliseconds since the Unix epoch.
    pub created_at: i64,
}

fn from_row(row: &Row<'_>) -> rusqlite::Result<NotRun> {
    Ok(NotRun {
        id: row.get(0)?,
        slug: row.get(1)?,
        language: row.get(2)?,
        code: row.get(3)?,
        created_at: row.get(4)?,
    })
}

const COLUMNS: &str = "id, slug, language, code, created_at";

impl Store {
    /// One piece of code that was never run.
    pub fn not_run(&self, id: i64) -> Result<Option<NotRun>> {
        let mut stmt = self
            .conn
            .prepare_cached(&format!("SELECT {COLUMNS} FROM not_run WHERE id = ?1"))?;
        Ok(stmt.query_row([id], from_row).optional()?)
    }

    /// The code that was never run, **newest first**: that of `slug`, or of every problem; at most
    /// `limit` of it.
    pub fn not_run_of(&self, slug: Option<&str>, limit: Option<u32>) -> Result<Vec<NotRun>> {
        let only = if slug.is_some() {
            "slug = ?1"
        } else {
            "?1 IS NULL"
        };
        let rows = self
            .conn
            .prepare_cached(&format!(
                "SELECT {COLUMNS} FROM not_run WHERE {only} ORDER BY id DESC LIMIT ?2"
            ))?
            // SQLite reads a negative limit as none.
            .query_map(params![slug, limit.map_or(-1, i64::from)], from_row)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// [`Store::save_draft`], first keeping the draft it replaces if that was never run, in one
    /// transaction. Returns the id of what was kept.
    pub fn save_draft_keeping(
        &self,
        slug: &str,
        language: &str,
        code: &str,
        starter: &str,
    ) -> Result<Option<i64>> {
        let tx = self.write()?;
        // Read after the lock is taken, so times follow the order of the writes.
        let now = self.now_ms();
        let replaced = self
            .draft(slug, language)?
            .is_some_and(|draft| draft.code != code);
        let kept = if replaced {
            self.keep_draft(slug, language, starter, now)?
        } else {
            None
        };
        self.save_draft(slug, language, code)?;
        tx.commit()?;
        Ok(kept)
    }

    /// Keeps the draft of `slug` if it would be lost otherwise: it is not blank, not the starter
    /// code and not the code of a submission. Returns the id it is under, which is an old one when
    /// the last code kept is the same. The caller holds a write transaction.
    pub(super) fn keep_draft(
        &self,
        slug: &str,
        language: &str,
        starter: &str,
        now: i64,
    ) -> Result<Option<i64>> {
        let Some(draft) = self.draft(slug, language)? else {
            return Ok(None);
        };
        let code = draft.code;
        if code.trim().is_empty() || code == starter {
            return Ok(None);
        }
        let ran: bool = self
            .conn
            .prepare_cached(
                "SELECT EXISTS (SELECT 1 FROM submissions \
                 WHERE slug = ?1 AND language = ?2 AND code = ?3)",
            )?
            .query_row([slug, language, &code], |row| row.get(0))?;
        if ran {
            return Ok(None);
        }
        let last = self.not_run_of(Some(slug), Some(1))?.pop();
        if let Some(last) = last
            && last.code == code
            && last.language == language
        {
            return Ok(Some(last.id));
        }
        self.conn
            .prepare_cached(
                "INSERT INTO not_run (slug, language, code, created_at) VALUES (?1, ?2, ?3, ?4)",
            )?
            .execute(params![slug, language, code, now])?;
        Ok(Some(self.conn.last_insert_rowid()))
    }
}
