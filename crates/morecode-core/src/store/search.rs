//! The problem list's query: the index joined with the user's progress, filtered and sorted.

use std::collections::HashMap;

use rusqlite::{Row, named_params};

use super::error::Result;
use super::index::{Difficulty, fts_query, topics_from_column};
use super::progress::Status;
use super::{HiddenTopics, Store};

text_enum! {
    /// What a search is sorted by.
    #[derive(Default)]
    Sort {
        /// Display order: by pack name, then the pack's own order.
        #[default]
        Pack => "pack",
        /// By title, ignoring case.
        Title => "title",
        /// Easy, Medium, Hard.
        Difficulty => "difficulty",
        /// Easy, Medium, Hard, then by title, ignoring case: an order that does not follow the
        /// pack's, which groups problems by topic.
        Easiest => "easiest",
        /// The order of the set the query filters by; display order without one.
        Set => "set",
        /// The learning path's: topic by topic as the path has them, each topic's problems in
        /// display order, those of no topic of the path last. [`Catalog::search`](crate::catalog::Catalog::search)
        /// does it; the store alone gives display order.
        Path => "path",
    }
}

/// Which problems to list, and in what order. The default is every problem in display order.
///
/// A problem is listed when it passes every filter. An empty list or `None` filters nothing.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SearchQuery {
    /// Matched against the name: the title contains this text, ignoring case, or the slug does,
    /// or every word of it starts a word of the title (ignoring case and accents). Surrounding
    /// white space is ignored; blank text filters nothing.
    pub text: Option<String>,
    /// Any of these difficulties.
    pub difficulties: Vec<Difficulty>,
    /// At least one of these topics, named exactly, whether the problem's main one or not.
    pub topics: Vec<String>,
    /// Any of these statuses. [`Status::Todo`] is "not started".
    pub statuses: Vec<Status>,
    /// Only starred problems (`true`), or only the others (`false`).
    pub starred: Option<bool>,
    /// Only the problems of this set, by id; resolved by [`Catalog::search`](crate::catalog::Catalog::search).
    pub set: Option<String>,
    /// The order. Ties keep display order, but for [`Sort::Easiest`], where they go by slug.
    pub sort: Sort,
}

/// A problem as a list shows it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProblemSummary {
    pub slug: String,
    pub pack: String,
    pub title: String,
    pub difficulty: Difficulty,
    /// The main topic first, then the others, in the pack's order.
    pub topics: Vec<String>,
    /// Do not show `topics`, or what gives them away: the user hides them
    /// ([`Store::blind`]) and has not solved the problem.
    pub topics_hidden: bool,
    pub status: Status,
    pub starred: bool,
    /// The runtime of the user's best submission, if there is one and it was timed.
    pub best_runtime_ns: Option<u64>,
}

/// How titles and search text are compared: lowercased one character at a time, so that a part
/// of a title folds the same way as the whole of it (`str::to_lowercase` looks at neighbours).
pub(crate) fn fold(text: &str) -> String {
    text.chars().flat_map(char::to_lowercase).collect()
}

/// What the title conditions of a search take: the text as titles are compared (`NULL` when it
/// filters nothing), and its words as an FTS5 query.
pub(super) fn text_parameters(text: Option<&str>) -> (Option<String>, String) {
    let text = text.map(str::trim).filter(|text| !text.is_empty());
    // `""` is an empty phrase, which matches nothing: text without a word has no FTS match.
    let words = text
        .and_then(fts_query)
        .unwrap_or_else(|| "\"\"".to_owned());
    (text.map(fold), words)
}

/// A `NULL` parameter switches its filter off, so one statement serves every query.
const SEARCH: &str = "
SELECT p.slug, p.pack, p.title, p.difficulty, p.topic_list,
       coalesce(g.status, 'todo'), coalesce(g.starred, 0), s.runtime_ns
FROM problems p
LEFT JOIN progress g ON g.slug = p.slug
LEFT JOIN submissions s ON s.id = g.best_submission
WHERE (:text IS NULL
       OR instr(p.title_folded, :text) > 0
       OR instr(p.slug, :text) > 0
       OR p.rowid IN (SELECT rowid FROM problems_fts WHERE problems_fts MATCH :words))
  AND (:difficulties IS NULL
       OR p.difficulty IN (SELECT value FROM json_each(:difficulties)))
  AND (:topics IS NULL
       OR p.slug IN (SELECT slug FROM problem_topics
                     WHERE topic IN (SELECT value FROM json_each(:topics))))
  AND (:statuses IS NULL
       OR coalesce(g.status, 'todo') IN (SELECT value FROM json_each(:statuses)))
  AND (:starred IS NULL OR coalesce(g.starred, 0) = :starred)
  AND (:within IS NULL OR p.slug IN (SELECT value FROM json_each(:within)))
ORDER BY ";

/// [`SEARCH`] in the order `sort` asks for. Display order comes straight from the index
/// `problems_by_pack`, with nothing to sort.
fn search_sql(sort: Sort) -> String {
    const DIFFICULTY: &str = "CASE p.difficulty WHEN 'easy' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END";
    const DISPLAY: &str = "p.pack, p.position, p.slug";
    match sort {
        // A set's order is not in the database for a pack's set: sorted once read.
        Sort::Pack | Sort::Set | Sort::Path => format!("{SEARCH}{DISPLAY}"),
        Sort::Title => format!("{SEARCH}p.title_folded, {DISPLAY}"),
        Sort::Difficulty => format!("{SEARCH}{DIFFICULTY}, {DISPLAY}"),
        Sort::Easiest => format!("{SEARCH}{DIFFICULTY}, p.title_folded, p.slug"),
    }
}

/// `values` as a JSON array for `json_each`, or `NULL` when there are none.
fn json_set<'a>(values: impl Iterator<Item = &'a str>) -> Option<String> {
    let values: Vec<&str> = values.collect();
    (!values.is_empty()).then(|| serde_json::Value::from(values).to_string())
}

fn summary_from_row(row: &Row<'_>, hidden: &HiddenTopics) -> rusqlite::Result<ProblemSummary> {
    let status = row.get(5)?;
    let slug: String = row.get(0)?;
    Ok(ProblemSummary {
        topics_hidden: hidden.hides(&slug, status),
        slug,
        pack: row.get(1)?,
        title: row.get(2)?,
        difficulty: row.get(3)?,
        topics: topics_from_column(row, 4)?,
        status,
        starred: row.get(6)?,
        best_runtime_ns: row.get(7)?,
    })
}

impl Store {
    /// The indexed problems that pass `query`, with the user's progress on each. `within` holds
    /// the slugs of `query.set`, in its order: nothing else is listed, even when it is empty.
    pub(crate) fn search_problems(
        &self,
        query: &SearchQuery,
        within: Option<&[String]>,
    ) -> Result<Vec<ProblemSummary>> {
        let (text, words) = text_parameters(query.text.as_deref());
        let hidden = HiddenTopics::read(self)?;
        let mut stmt = self.conn.prepare_cached(&search_sql(query.sort))?;
        let mut rows: Vec<ProblemSummary> = stmt
            .query_map(
                named_params! {
                    ":text": text,
                    ":words": words,
                    ":difficulties": json_set(query.difficulties.iter().map(|d| d.as_str())),
                    ":topics": json_set(query.topics.iter().map(String::as_str)),
                    ":statuses": json_set(query.statuses.iter().map(|s| s.as_str())),
                    ":starred": query.starred,
                    ":within": within.map(|slugs| serde_json::json!(slugs).to_string()),
                },
                |row| summary_from_row(row, &hidden),
            )?
            .collect::<rusqlite::Result<_>>()?;
        if let (Sort::Set, Some(slugs)) = (query.sort, within) {
            let at: HashMap<&str, usize> = slugs.iter().map(String::as_str).zip(0..).collect();
            rows.sort_by_key(|problem| at.get(problem.slug.as_str()).copied());
        }
        Ok(rows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::DataDir;

    #[test]
    fn listing_in_display_order_reads_an_index_and_sorts_nothing() {
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        let mut stmt = store
            .conn
            .prepare(&format!("EXPLAIN QUERY PLAN {}", search_sql(Sort::Pack)))
            .unwrap();
        let nulls = std::iter::repeat_n(rusqlite::types::Null, stmt.parameter_count());
        let plan: Vec<String> = stmt
            .query_map(rusqlite::params_from_iter(nulls), |row| row.get(3))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        let plan = plan.join("\n");
        assert!(plan.contains("problems_by_pack"), "{plan}");
        assert!(!plan.contains("TEMP B-TREE"), "{plan}");
    }
}
