//! `custom_cases`: inputs the user typed, and failing cases they kept.

use rusqlite::params;

use super::Store;
use super::error::Result;

text_enum! {
    /// Where a custom case came from.
    CaseOrigin {
        /// Typed by the user.
        Typed => "typed",
        /// A failing case kept from a run.
        Kept => "kept",
    }
}

/// A custom case to add.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewCustomCase {
    pub slug: String,
    /// The arguments; [`crate::progress`] writes a JSON array of canonical values.
    pub input: String,
    /// `None`: run it without checking the output.
    pub expected: Option<String>,
    pub origin: CaseOrigin,
    /// The submission a kept case came from.
    pub source_submission: Option<i64>,
}

/// A stored custom case.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CustomCase {
    pub id: i64,
    pub slug: String,
    pub input: String,
    pub expected: Option<String>,
    pub origin: CaseOrigin,
    pub source_submission: Option<i64>,
    /// Milliseconds since the Unix epoch.
    pub created_at: i64,
}

impl Store {
    /// Add a custom case; returns its id. `source_submission` must name a recorded submission.
    pub fn add_custom_case(&self, new: &NewCustomCase) -> Result<i64> {
        let mut stmt = self.conn.prepare_cached(
            "INSERT INTO custom_cases (slug, input, expected, origin, source_submission, \
             created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )?;
        stmt.execute(params![
            new.slug,
            new.input,
            new.expected,
            new.origin,
            new.source_submission,
            self.now_ms(),
        ])?;
        Ok(self.conn.last_insert_rowid())
    }

    /// The custom cases of `slug`, oldest first.
    pub fn custom_cases(&self, slug: &str) -> Result<Vec<CustomCase>> {
        let mut stmt = self.conn.prepare_cached(
            "SELECT id, slug, input, expected, origin, source_submission, created_at \
             FROM custom_cases WHERE slug = ?1 ORDER BY id",
        )?;
        let rows = stmt
            .query_map([slug], |row| {
                Ok(CustomCase {
                    id: row.get(0)?,
                    slug: row.get(1)?,
                    input: row.get(2)?,
                    expected: row.get(3)?,
                    origin: row.get(4)?,
                    source_submission: row.get(5)?,
                    created_at: row.get(6)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// Delete the custom case `id` of `slug`; returns whether that problem had it.
    pub fn delete_custom_case(&self, slug: &str, id: i64) -> Result<bool> {
        let mut stmt = self
            .conn
            .prepare_cached("DELETE FROM custom_cases WHERE slug = ?1 AND id = ?2")?;
        Ok(stmt.execute(params![slug, id])? > 0)
    }
}
