//! The index tables: `problems`, `problem_topics` and the FTS5 tables `problems_fts` and
//! `wiki_pages` ([`super::wiki`]).
//!
//! They are a cache of the packs, so they are not migrated: when any of them is missing or was
//! made by a different layout ([`INDEX_VERSION`]), all of them are dropped and created empty, and
//! the catalog fills them again. No user table refers to them.

use std::collections::{BTreeSet, HashMap};

use rusqlite::{Connection, OptionalExtension, Row, Transaction, TransactionBehavior, params};

use super::Store;
use super::error::Result;
use super::search::fold;

/// The layout of the index tables. Bump it to rebuild them on the next open.
const INDEX_VERSION: i64 = 4;

const OBJECTS: &[(&str, &str)] = &[
    ("table", "index_meta"),
    ("table", "problems"),
    ("table", "problem_topics"),
    ("table", "problems_fts"),
    ("table", "wiki_pages"),
    ("index", "problems_by_pack"),
    ("index", "problem_topics_by_topic"),
    ("trigger", "problems_fts_insert"),
    ("trigger", "problems_fts_delete"),
    ("trigger", "problems_fts_update"),
];

const DROP: &str = "
DROP TABLE IF EXISTS index_meta;
DROP TABLE IF EXISTS problem_topics;
DROP TABLE IF EXISTS problems_fts;
DROP TABLE IF EXISTS problems;
DROP TABLE IF EXISTS wiki_pages;
";

const CREATE: &str = "
CREATE TABLE problems (
    slug        TEXT PRIMARY KEY NOT NULL,
    pack        TEXT NOT NULL,
    position    INTEGER NOT NULL,
    title       TEXT NOT NULL,
    title_folded TEXT NOT NULL,
    topic_list  TEXT NOT NULL,
    difficulty  TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
    limits      TEXT NOT NULL,
    hash        TEXT NOT NULL
);
CREATE INDEX problems_by_pack ON problems (pack, position, slug);
CREATE TABLE problem_topics (
    slug   TEXT NOT NULL REFERENCES problems (slug) ON DELETE CASCADE,
    topic  TEXT NOT NULL,
    PRIMARY KEY (slug, topic)
) WITHOUT ROWID;
CREATE INDEX problem_topics_by_topic ON problem_topics (topic, slug);
CREATE VIRTUAL TABLE problems_fts USING fts5 (
    title, slug UNINDEXED, tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TRIGGER problems_fts_insert AFTER INSERT ON problems BEGIN
    INSERT INTO problems_fts (rowid, title, slug) VALUES (new.rowid, new.title, new.slug);
END;
CREATE TRIGGER problems_fts_delete AFTER DELETE ON problems BEGIN
    DELETE FROM problems_fts WHERE rowid = old.rowid;
END;
CREATE TRIGGER problems_fts_update AFTER UPDATE ON problems BEGIN
    DELETE FROM problems_fts WHERE rowid = old.rowid;
    INSERT INTO problems_fts (rowid, title, slug) VALUES (new.rowid, new.title, new.slug);
END;
CREATE VIRTUAL TABLE wiki_pages USING fts5 (
    slug UNINDEXED, pack UNINDEXED, title, title_folded UNINDEXED, topic_list UNINDEXED,
    tokenize = 'unicode61 remove_diacritics 2'
);
CREATE TABLE index_meta (version INTEGER NOT NULL);
";

/// Make sure the index tables exist in the current layout; returns whether they were recreated.
pub(crate) fn ensure(conn: &Connection) -> Result<bool> {
    if is_current(conn)? {
        return Ok(false);
    }
    let tx = Transaction::new_unchecked(conn, TransactionBehavior::Immediate)?;
    if is_current(&tx)? {
        return Ok(false);
    }
    tx.execute_batch(DROP)?;
    tx.execute_batch(CREATE)?;
    tx.execute(
        "INSERT INTO index_meta (version) VALUES (?1)",
        [INDEX_VERSION],
    )?;
    tx.commit()?;
    Ok(true)
}

/// Drop the index tables. Backups do this: the packs hold that data.
pub(crate) fn drop_all(conn: &Connection) -> Result<()> {
    Ok(conn.execute_batch(DROP)?)
}

fn is_current(conn: &Connection) -> Result<bool> {
    let mut exists = conn.prepare("SELECT 1 FROM sqlite_schema WHERE type = ?1 AND name = ?2")?;
    for (kind, name) in OBJECTS {
        if !exists.exists(params![kind, name])? {
            return Ok(false);
        }
    }
    let version: Option<i64> = conn
        .query_row("SELECT max(version) FROM index_meta", [], |row| row.get(0))
        .optional()?
        .flatten();
    Ok(version == Some(INDEX_VERSION))
}

text_enum! {
    /// How hard a problem is.
    Difficulty {
        Easy => "easy",
        Medium => "medium",
        Hard => "hard",
    }
}

/// One problem as the index holds it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct IndexProblem {
    pub slug: String,
    pub pack: String,
    /// Where the problem comes in its pack's display order: the pack's `problems` list, if it
    /// has one, else whatever order the catalog gives.
    pub position: u32,
    pub title: String,
    pub difficulty: Difficulty,
    /// The problem's limits as the pack states them, as JSON. The judge reads them.
    pub limits: String,
    /// The hash of the problem's files, to tell when the index is stale.
    pub hash: String,
    /// Sorted, without duplicates, when read back.
    pub topics: Vec<String>,
}

const PROBLEM_COLUMNS: &str = "slug, pack, position, title, difficulty, limits, hash";

fn problem_from_row(row: &Row<'_>) -> rusqlite::Result<IndexProblem> {
    Ok(IndexProblem {
        slug: row.get(0)?,
        pack: row.get(1)?,
        position: row.get(2)?,
        title: row.get(3)?,
        difficulty: row.get(4)?,
        limits: row.get(5)?,
        hash: row.get(6)?,
        topics: Vec::new(),
    })
}

impl Store {
    /// Replace the whole index with `problems`, in one transaction.
    pub fn replace_index(&self, problems: &[IndexProblem]) -> Result<()> {
        let tx = self.write()?;
        tx.execute_batch("DELETE FROM problem_topics; DELETE FROM problems;")?;
        {
            let mut problem = tx.prepare(&format!(
                "INSERT INTO problems ({PROBLEM_COLUMNS}, title_folded, topic_list) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
            ))?;
            let mut topic =
                tx.prepare("INSERT OR IGNORE INTO problem_topics (slug, topic) VALUES (?1, ?2)")?;
            for p in problems {
                problem.execute(params![
                    p.slug,
                    p.pack,
                    p.position,
                    p.title,
                    p.difficulty,
                    p.limits,
                    p.hash,
                    fold(&p.title),
                    topic_list(&p.topics)
                ])?;
                for name in &p.topics {
                    topic.execute(params![p.slug, name])?;
                }
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// One problem, with its topics.
    pub fn problem(&self, slug: &str) -> Result<Option<IndexProblem>> {
        let found = self
            .conn
            .query_row(
                &format!("SELECT {PROBLEM_COLUMNS} FROM problems WHERE slug = ?1"),
                [slug],
                problem_from_row,
            )
            .optional()?;
        let Some(mut problem) = found else {
            return Ok(None);
        };
        let mut stmt = self
            .conn
            .prepare_cached("SELECT topic FROM problem_topics WHERE slug = ?1 ORDER BY topic")?;
        problem.topics = stmt
            .query_map([slug], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(Some(problem))
    }

    /// Every problem, in display order (by pack, then position in the pack, then slug), with
    /// its topics.
    pub fn problems(&self) -> Result<Vec<IndexProblem>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT {PROBLEM_COLUMNS} FROM problems ORDER BY pack, position, slug"
        ))?;
        let mut problems: Vec<IndexProblem> = stmt
            .query_map([], problem_from_row)?
            .collect::<rusqlite::Result<_>>()?;
        let at: HashMap<String, usize> = problems
            .iter()
            .enumerate()
            .map(|(at, p)| (p.slug.clone(), at))
            .collect();
        let mut stmt = self
            .conn
            .prepare_cached("SELECT slug, topic FROM problem_topics ORDER BY slug, topic")?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let slug: String = row.get(0)?;
            if let Some(&at) = at.get(&slug) {
                problems[at].topics.push(row.get(1)?);
            }
        }
        Ok(problems)
    }

    /// The slugs whose title matches every word of `text` (each word as a prefix), best first.
    /// Any text is safe: it is never read as FTS5 syntax.
    pub fn search_titles(&self, text: &str) -> Result<Vec<String>> {
        let Some(query) = fts_query(text) else {
            return Ok(Vec::new());
        };
        let mut stmt = self.conn.prepare_cached(
            "SELECT slug FROM problems_fts WHERE problems_fts MATCH ?1 ORDER BY rank, slug",
        )?;
        let slugs = stmt
            .query_map([query], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(slugs)
    }
}

/// The topics as the search reads them back: a JSON array, sorted, without duplicates. It repeats
/// `problem_topics`, so that listing needs no query per problem.
fn topic_list(topics: &[String]) -> String {
    let topics: BTreeSet<&str> = topics.iter().map(String::as_str).collect();
    serde_json::Value::from_iter(topics).to_string()
}

/// Each word becomes a quoted prefix term, so no input is read as an FTS5 operator.
pub(crate) fn fts_query(text: &str) -> Option<String> {
    let terms: Vec<String> = text
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(|word| format!("\"{word}\"*"))
        .collect();
    (!terms.is_empty()).then(|| terms.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn queries_quote_every_word() {
        assert_eq!(fts_query("two sum"), Some("\"two\"* \"sum\"*".into()));
        assert_eq!(
            fts_query("NOT \"a\" OR b*"),
            Some("\"NOT\"* \"a\"* \"OR\"* \"b\"*".into())
        );
        assert_eq!(fts_query("  -- () "), None);
    }
}
