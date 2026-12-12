//! The index of wiki pages: the FTS5 table `wiki_pages`, a cache of the packs like the other index
//! tables.

use rusqlite::{Row, named_params, params, types::Type};

use super::Store;
use super::error::Result;
use super::search::{fold, text_parameters};

/// A wiki page as the index lists it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiSummary {
    pub slug: String,
    pub pack: String,
    pub title: String,
    /// Sorted, without duplicates.
    pub topics: Vec<String>,
}

/// The title rules of the problem search ([`super::SearchQuery::text`]).
const SEARCH: &str = "
SELECT slug, pack, title, topic_list
FROM wiki_pages
WHERE :text IS NULL
   OR instr(title_folded, :text) > 0
   OR instr(slug, :text) > 0
   OR rowid IN (SELECT rowid FROM wiki_pages WHERE wiki_pages MATCH :words)
ORDER BY title_folded, slug";

fn summary_from_row(row: &Row<'_>) -> rusqlite::Result<WikiSummary> {
    let topics: String = row.get(3)?;
    Ok(WikiSummary {
        slug: row.get(0)?,
        pack: row.get(1)?,
        title: row.get(2)?,
        topics: serde_json::from_str(&topics)
            .map_err(|e| rusqlite::Error::FromSqlConversionFailure(3, Type::Text, Box::new(e)))?,
    })
}

impl Store {
    /// Replace the whole wiki index with `pages`, in one transaction.
    pub fn replace_wiki_index(&self, pages: &[WikiSummary]) -> Result<()> {
        let tx = self.write()?;
        tx.execute("DELETE FROM wiki_pages", [])?;
        {
            let mut insert = tx.prepare(
                "INSERT INTO wiki_pages (slug, pack, title, title_folded, topic_list) \
                 VALUES (?1, ?2, ?3, ?4, ?5)",
            )?;
            for page in pages {
                insert.execute(params![
                    page.slug,
                    page.pack,
                    page.title,
                    fold(&page.title),
                    serde_json::Value::from(page.topics.clone()).to_string(),
                ])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// The pages whose name passes `text`, by the rules of the problem search, in the order of
    /// their titles ignoring case. `None` or blank text lists every page.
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
