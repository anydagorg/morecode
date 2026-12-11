//! `sets` and `set_items`: the user's own problem sets, each an ordered list of slugs without
//! duplicates. The rules (ids, titles, which sets can change) are in [`crate::sets`].
//!
//! Positions run from 0 without gaps; every change that moves one happens in one write
//! transaction.

use rusqlite::{OptionalExtension, Row, Transaction, params};

use super::Store;
use super::error::Result;

/// A set of the user's, without its problems.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredSet {
    pub id: i64,
    pub title: String,
    pub description: String,
    /// Milliseconds since the Unix epoch.
    pub created_at: i64,
}

/// What a change to a set's problems did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SetChange {
    /// There is no such set.
    NoSet,
    /// The set does not hold that problem, so there was nothing to remove or move.
    NotInSet,
    /// The set is now as asked, whether or not anything had to change.
    Done,
}

const COLUMNS: &str = "id, title, description, created_at";

fn from_row(row: &Row<'_>) -> rusqlite::Result<StoredSet> {
    Ok(StoredSet {
        id: row.get(0)?,
        title: row.get(1)?,
        description: row.get(2)?,
        created_at: row.get(3)?,
    })
}

fn exists(tx: &Transaction<'_>, id: i64) -> Result<bool> {
    let mut stmt = tx.prepare_cached("SELECT 1 FROM sets WHERE id = ?1")?;
    Ok(stmt.exists([id])?)
}

fn position(tx: &Transaction<'_>, id: i64, slug: &str) -> Result<Option<i64>> {
    let mut stmt =
        tx.prepare_cached("SELECT position FROM set_items WHERE set_id = ?1 AND slug = ?2")?;
    Ok(stmt
        .query_row(params![id, slug], |row| row.get(0))
        .optional()?)
}

fn items(conn: &rusqlite::Connection, id: i64) -> Result<Vec<String>> {
    let mut stmt =
        conn.prepare_cached("SELECT slug FROM set_items WHERE set_id = ?1 ORDER BY position")?;
    let slugs = stmt
        .query_map([id], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    Ok(slugs)
}

impl Store {
    /// A new empty set; returns its id, which is never reused.
    pub fn create_set(&self, title: &str, description: &str) -> Result<i64> {
        let mut stmt = self.conn.prepare_cached(
            "INSERT INTO sets (title, description, created_at) VALUES (?1, ?2, ?3)",
        )?;
        stmt.execute(params![title, description, self.now_ms()])?;
        Ok(self.conn.last_insert_rowid())
    }

    /// Every set of the user's, oldest first.
    pub fn user_sets(&self) -> Result<Vec<StoredSet>> {
        let mut stmt = self
            .conn
            .prepare_cached(&format!("SELECT {COLUMNS} FROM sets ORDER BY id"))?;
        let sets = stmt
            .query_map([], from_row)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(sets)
    }

    /// The set `id`, if there is one.
    pub fn user_set(&self, id: i64) -> Result<Option<StoredSet>> {
        let mut stmt = self
            .conn
            .prepare_cached(&format!("SELECT {COLUMNS} FROM sets WHERE id = ?1"))?;
        Ok(stmt.query_row([id], from_row).optional()?)
    }

    /// Changes what is given and keeps the rest; returns whether there is such a set.
    pub fn update_set(
        &self,
        id: i64,
        title: Option<&str>,
        description: Option<&str>,
    ) -> Result<bool> {
        let mut stmt = self.conn.prepare_cached(
            "UPDATE sets SET title = coalesce(?2, title), \
             description = coalesce(?3, description) WHERE id = ?1",
        )?;
        Ok(stmt.execute(params![id, title, description])? > 0)
    }

    /// Deletes a set and its items; returns whether there was one.
    pub fn delete_set(&self, id: i64) -> Result<bool> {
        let mut stmt = self.conn.prepare_cached("DELETE FROM sets WHERE id = ?1")?;
        Ok(stmt.execute([id])? > 0)
    }

    /// The slugs of the set `id`, in order; empty when there is no such set.
    pub fn set_items(&self, id: i64) -> Result<Vec<String>> {
        items(&self.conn, id)
    }

    /// Puts `slug` at the end of the set, or leaves it where it is when the set already has it.
    pub fn add_set_item(&self, id: i64, slug: &str) -> Result<SetChange> {
        let tx = self.write()?;
        if !exists(&tx, id)? {
            return Ok(SetChange::NoSet);
        }
        tx.prepare_cached(
            "INSERT INTO set_items (set_id, slug, position) \
             SELECT ?1, ?2, count(*) FROM set_items WHERE set_id = ?1 \
             ON CONFLICT (set_id, slug) DO NOTHING",
        )?
        .execute(params![id, slug])?;
        tx.commit()?;
        Ok(SetChange::Done)
    }

    /// Takes `slug` out of the set; the problems after it move up.
    pub fn remove_set_item(&self, id: i64, slug: &str) -> Result<SetChange> {
        let tx = self.write()?;
        if !exists(&tx, id)? {
            return Ok(SetChange::NoSet);
        }
        let Some(at) = position(&tx, id, slug)? else {
            return Ok(SetChange::NotInSet);
        };
        tx.prepare_cached("DELETE FROM set_items WHERE set_id = ?1 AND slug = ?2")?
            .execute(params![id, slug])?;
        tx.prepare_cached(
            "UPDATE set_items SET position = position - 1 WHERE set_id = ?1 AND position > ?2",
        )?
        .execute(params![id, at])?;
        tx.commit()?;
        Ok(SetChange::Done)
    }

    /// Moves `slug` to be the set's problem number `to`, counted from 0; past the end is the end.
    pub fn move_set_item(&self, id: i64, slug: &str, to: usize) -> Result<SetChange> {
        let tx = self.write()?;
        if !exists(&tx, id)? {
            return Ok(SetChange::NoSet);
        }
        let mut slugs = items(&tx, id)?;
        let Some(from) = slugs.iter().position(|s| s == slug) else {
            return Ok(SetChange::NotInSet);
        };
        let moved = slugs.remove(from);
        slugs.insert(to.min(slugs.len()), moved);
        {
            let mut update = tx.prepare_cached(
                "UPDATE set_items SET position = ?3 WHERE set_id = ?1 AND slug = ?2",
            )?;
            for (position, slug) in (0_i64..).zip(&slugs) {
                update.execute(params![id, slug, position])?;
            }
        }
        tx.commit()?;
        Ok(SetChange::Done)
    }
}
