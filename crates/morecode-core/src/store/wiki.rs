//! The index of wiki pages: the FTS5 table `wiki_pages`, a cache of the packs like the other index
//! tables.

use morecode_judge::pack::Subject;
use rusqlite::{Row, named_params, params};

use super::Store;
use super::error::Result;
use super::index::topics_from_column;
use super::search::{fold, text_parameters};

/// A wiki page as the index lists it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiSummary {
    pub slug: String,
    pub pack: String,
    /// What its pack teaches (`pack.toml`'s `subject`).
    pub subject: Subject,
    pub title: String,
    /// The one it belongs to first, then the others it explains. Empty for a page about no topic.
    pub topics: Vec<String>,
    /// On the overview of the topic it belongs to, that topic in one line.
    pub overview: Option<String>,
}

impl WikiSummary {
    /// The topic the page belongs to.
    pub fn topic(&self) -> Option<&str> {
        self.topics.first().map(String::as_str)
    }
}

/// The title rules of the problem search ([`super::SearchQuery::text`]), over a page's name: its
/// topic, then its title. A row's `rowid` is its place in the index.
const SEARCH: &str = "
SELECT slug, pack, subject, title, topic_list, overview
FROM wiki_pages
WHERE :text IS NULL
   OR instr(name_folded, :text) > 0
   OR instr(slug, :text) > 0
   OR rowid IN (SELECT rowid FROM wiki_pages WHERE wiki_pages MATCH :words)
ORDER BY rowid";

fn summary_from_row(row: &Row<'_>) -> rusqlite::Result<WikiSummary> {
    Ok(WikiSummary {
        slug: row.get(0)?,
        pack: row.get(1)?,
        // The index is rebuilt from the packs, which name only subjects this build knows.
        subject: Subject::parse(&row.get::<_, String>(2)?).unwrap_or_default(),
        title: row.get(3)?,
        topics: topics_from_column(row, 4)?,
        overview: row.get(5)?,
    })
}

impl Store {
    /// Replace the whole wiki index with `pages`, kept in their order, in one transaction.
    pub fn replace_wiki_index(&self, pages: &[WikiSummary]) -> Result<()> {
        let tx = self.write()?;
        tx.execute("DELETE FROM wiki_pages", [])?;
        {
            let mut insert = tx.prepare(
                "INSERT INTO wiki_pages \
                 (rowid, name, name_folded, slug, pack, subject, title, topic_list, overview) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            )?;
            for (place, page) in (1_i64..).zip(pages) {
                let name = match page.topic() {
                    Some(topic) => format!("{topic} {}", page.title),
                    None => page.title.clone(),
                };
                insert.execute(params![
                    place,
                    name,
                    fold(&name),
                    page.slug,
                    page.pack,
                    page.subject.as_str(),
                    page.title,
                    serde_json::json!(page.topics).to_string(),
                    page.overview,
                ])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// The pages whose topic and title pass `text`, by the rules of the problem search, in the
    /// index's order. `None` or blank text lists every page.
    pub fn search_wiki(&self, text: Option<&str>) -> Result<Vec<WikiSummary>> {
        let (text, words) = text_parameters(text);
        let mut stmt = self.conn.prepare_cached(SEARCH)?;
        let pages = stmt
            .query_map(
                named_params! { ":text": text, ":words": words },
                summary_from_row,
            )?
            .collect::<rusqlite::Result<_>>()?;
        Ok(pages)
    }
}
