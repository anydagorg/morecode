//! `lesson_reads`: the read mark of a wiki lesson, one row for each time it is marked.
//!
//! A row names a slug and no table, so a page that leaves every pack keeps its mark, and reads as
//! marked again if it comes back. Marking a lesson that is marked already changes nothing, so the
//! mark keeps the day it was first set; unmarking deletes all of the lesson's rows.

use std::collections::BTreeMap;

use rusqlite::{OptionalExtension, params};

use super::Store;
use super::clock::{Date, local_date_sql};
use super::error::Result;

impl Store {
    /// Mark the lesson `slug` read now, unless it is marked: returns when it was marked, in
    /// milliseconds since the Unix epoch.
    pub fn mark_lesson_read(&self, slug: &str) -> Result<i64> {
        let tx = self.write()?;
        // Read after the lock is taken, so times follow the order of the writes.
        let now = self.now_ms();
        let marked: Option<i64> = tx
            .query_row(
                "SELECT max(read_at) FROM lesson_reads WHERE slug = ?1",
                [slug],
                |row| row.get(0),
            )
            .optional()?
            .flatten();
        let at = match marked {
            Some(at) => at,
            None => {
                tx.execute(
                    "INSERT INTO lesson_reads (slug, read_at) VALUES (?1, ?2)",
                    params![slug, now],
                )?;
                now
            }
        };
        tx.commit()?;
        Ok(at)
    }

    /// Delete the mark of the lesson `slug`; returns whether it was marked.
    pub fn unmark_lesson_read(&self, slug: &str) -> Result<bool> {
        let mut stmt = self
            .conn
            .prepare_cached("DELETE FROM lesson_reads WHERE slug = ?1")?;
        Ok(stmt.execute([slug])? > 0)
    }

    /// When the lesson `slug` was last marked read, if it is.
    pub fn lesson_read_at(&self, slug: &str) -> Result<Option<i64>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT max(read_at) FROM lesson_reads WHERE slug = ?1")?;
        Ok(stmt.query_row([slug], |row| row.get(0))?)
    }

    /// Every marked lesson, by slug, with when it was last marked read, pages that no pack has
    /// included.
    pub fn lesson_reads(&self) -> Result<BTreeMap<String, i64>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT slug, max(read_at) FROM lesson_reads GROUP BY slug")?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// The calendar day, where the user is, of each marked lesson's mark: one date for each lesson
    /// that is marked, in no order.
    pub fn lesson_read_days(&self) -> Result<Vec<Date>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT {} FROM lesson_reads GROUP BY slug",
            local_date_sql("max(read_at)")
        ))?;
        let days = stmt
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(days)
    }
}
