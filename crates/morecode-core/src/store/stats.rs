//! The plain rows the stats numbers are counted from, and the local calendar day they happened
//! on. The counting is a pure function in [`crate::progress::stats`]; all SQL is here.

use super::Store;
use super::clock::Date;
use super::error::{Result, StoreError};
use super::index::Difficulty;
use super::submissions::Mode;

const STATS_PROBLEMS_SQL: &str = "SELECT slug, difficulty, json_extract(topic_list, '$[0]') \
                                   FROM problems ORDER BY slug";
const STATS_SUBMISSIONS_SQL: &str = "SELECT id, slug, mode, verdict, created_at, \
                                             solve_time_seconds FROM submissions ORDER BY id";
/// The one SQL expression that says which calendar day a moment is on: SQLite's `localtime`.
const LOCAL_DATE_SQL: &str = "SELECT date(?1 / 1000, 'unixepoch', 'localtime')";

fn parse_local_date(text: &str) -> Result<Date> {
    Date::parse(text).ok_or(StoreError::Invalid {
        field: "time",
        reason: "not a calendar day",
    })
}

/// One indexed problem as the stats count it: its difficulty and its main topic (`topics[0]`),
/// or none when it has no topics.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StatsProblem {
    pub slug: String,
    pub difficulty: Difficulty,
    pub topic: Option<String>,
}

/// One submission as the stats count it, with the calendar day where the user was when it was
/// recorded. It holds no code and no cases.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StatsSubmission {
    pub id: i64,
    pub slug: String,
    pub mode: Mode,
    pub verdict: String,
    pub day: Date,
    pub solve_time_seconds: Option<u64>,
}

/// Everything the counting reads, and today's local day, which says which week is this one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StatsInput {
    pub problems: Vec<StatsProblem>,
    pub submissions: Vec<StatsSubmission>,
    pub today: Date,
}

impl Store {
    /// The calendar day where the user is, of a moment `ms` milliseconds since the Unix epoch:
    /// SQLite's `localtime`, so past moments keep the offset they had then, summer time included.
    pub fn local_date(&self, ms: i64) -> Result<Date> {
        let text: String = self
            .conn
            .prepare_cached(LOCAL_DATE_SQL)?
            .query_row([ms], |row| row.get(0))?;
        parse_local_date(&text)
    }

    /// The indexed problems and the submissions, with the local day of each submission and of
    /// now. Reads only the columns the numbers need: never a submission's code or its cases.
    pub fn stats_input(&self) -> Result<StatsInput> {
        let today = self.local_date(self.now_ms())?;
        let problems = {
            let mut stmt = self.conn.prepare_cached(STATS_PROBLEMS_SQL)?;
            stmt.query_map([], |row| {
                Ok(StatsProblem {
                    slug: row.get(0)?,
                    difficulty: row.get(1)?,
                    topic: row.get(2)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?
        };
        let raw = {
            let mut stmt = self.conn.prepare_cached(STATS_SUBMISSIONS_SQL)?;
            stmt.query_map([], |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Mode>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, i64>(4)?,
                    row.get::<_, Option<u64>>(5)?,
                ))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?
        };
        let mut submissions = Vec::with_capacity(raw.len());
        let mut day_of = self.conn.prepare_cached(LOCAL_DATE_SQL)?;
        for (id, slug, mode, verdict, created_at, solve_time_seconds) in raw {
            let text: String = day_of.query_row([created_at], |row| row.get(0))?;
            submissions.push(StatsSubmission {
                id,
                slug,
                mode,
                verdict,
                day: parse_local_date(&text)?,
                solve_time_seconds,
            });
        }
        Ok(StatsInput {
            problems,
            submissions,
            today,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::DataDir;

    fn plan(store: &Store, sql: &str) -> String {
        let mut stmt = store
            .conn
            .prepare(&format!("EXPLAIN QUERY PLAN {sql}"))
            .unwrap();
        let nulls = std::iter::repeat_n(rusqlite::types::Null, stmt.parameter_count());
        let steps: Vec<String> = stmt
            .query_map(rusqlite::params_from_iter(nulls), |row| row.get(3))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        steps.join("\n")
    }

    #[test]
    fn the_stats_reads_no_code_or_cases_and_sorts_nothing() {
        assert!(!STATS_SUBMISSIONS_SQL.contains("code"));
        assert!(!STATS_SUBMISSIONS_SQL.contains("submission_cases"));
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        let submissions = plan(&store, STATS_SUBMISSIONS_SQL);
        assert!(!submissions.contains("TEMP B-TREE"), "{submissions}");
        assert!(!submissions.contains("submission_cases"), "{submissions}");
        let problems = plan(&store, STATS_PROBLEMS_SQL);
        assert!(!problems.contains("TEMP B-TREE"), "{problems}");
    }
}
