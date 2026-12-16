//! `drafts`: the code in the editor, per problem and language.

use rusqlite::{OptionalExtension, params};

use super::Store;
use super::error::Result;

/// A saved draft.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Draft {
    pub slug: String,
    pub language: String,
    pub code: String,
    /// Milliseconds since the Unix epoch.
    pub updated_at: i64,
}

/// When a problem was last worked on, as the drafts and the submissions say.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Worked {
    pub slug: String,
    /// When its draft was saved, if it has one; milliseconds since the Unix epoch.
    pub draft_saved_at: Option<i64>,
    /// When its last Run or Submit was recorded, if it has any.
    pub last_submission_at: Option<i64>,
}

impl Worked {
    /// The later of the two.
    pub fn last_at(&self) -> i64 {
        self.draft_saved_at
            .into_iter()
            .chain(self.last_submission_at)
            .max()
            .unwrap_or(0)
    }
}

impl Store {
    /// Every problem that has a draft in `language` or a Run or Submit, with when each was last
    /// touched. Not ordered.
    pub fn worked_on(&self, language: &str) -> Result<Vec<Worked>> {
        let mut stmt = self.conn.prepare_cached(
            "SELECT slug, max(draft_at), max(submission_at) FROM ( \
                 SELECT slug, updated_at AS draft_at, NULL AS submission_at \
                 FROM drafts WHERE language = ?1 \
                 UNION ALL \
                 SELECT slug, NULL, created_at FROM submissions \
             ) GROUP BY slug",
        )?;
        let worked = stmt
            .query_map([language], |row| {
                Ok(Worked {
                    slug: row.get(0)?,
                    draft_saved_at: row.get(1)?,
                    last_submission_at: row.get(2)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(worked)
    }

    /// The draft of `slug` in `language`.
    pub fn draft(&self, slug: &str, language: &str) -> Result<Option<Draft>> {
        let mut stmt = self.conn.prepare_cached(
            "SELECT slug, language, code, updated_at FROM drafts \
             WHERE slug = ?1 AND language = ?2",
        )?;
        let draft = stmt
            .query_row([slug, language], |row| {
                Ok(Draft {
                    slug: row.get(0)?,
                    language: row.get(1)?,
                    code: row.get(2)?,
                    updated_at: row.get(3)?,
                })
            })
            .optional()?;
        Ok(draft)
    }

    /// Save the draft of `slug` in `language`, replacing the previous one.
    pub fn save_draft(&self, slug: &str, language: &str, code: &str) -> Result<()> {
        let mut stmt = self.conn.prepare_cached(
            "INSERT OR REPLACE INTO drafts (slug, language, code, updated_at) \
             VALUES (?1, ?2, ?3, ?4)",
        )?;
        stmt.execute(params![slug, language, code, self.now_ms()])?;
        Ok(())
    }

    /// Delete a draft; returns whether there was one.
    pub fn delete_draft(&self, slug: &str, language: &str) -> Result<bool> {
        let mut stmt = self
            .conn
            .prepare_cached("DELETE FROM drafts WHERE slug = ?1 AND language = ?2")?;
        Ok(stmt.execute([slug, language])? > 0)
    }
}
