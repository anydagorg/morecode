//! The plain rows the stats numbers are counted from, and the local calendar day they happened
//! on. The counting is a pure function in [`crate::progress::stats`]; all SQL is here.

use morecode_judge::pack::Subject;

use super::Store;
use super::clock::{Date, local_date_sql};
use super::error::Result;
use super::index::{Difficulty, subject_from_column};
use super::submissions::Mode;

const STATS_PROBLEMS_SQL: &str = "SELECT slug, difficulty, json_extract(topic_list, '$[0]'), \
                                   subject FROM problems ORDER BY slug";

fn stats_submissions_sql() -> String {
    format!(
        "SELECT id, slug, mode, verdict, {}, solve_time_seconds FROM submissions ORDER BY id",
        local_date_sql("created_at")
    )
}

/// One indexed problem as the stats count it: its difficulty and its main topic (`topics[0]`),
/// or none when it has no topics, which is a topic of its pack's subject.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StatsProblem {
    pub slug: String,
    pub difficulty: Difficulty,
    pub subject: Subject,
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
    /// The indexed problems and the submissions, with the local day of each submission and of
    /// now. Reads only the columns the numbers need: never a submission's code or its cases.
    pub fn stats_input(&self) -> Result<StatsInput> {
        let today = self.local_today()?;
        let problems = {
            let mut stmt = self.conn.prepare_cached(STATS_PROBLEMS_SQL)?;
            stmt.query_map([], |row| {
                Ok(StatsProblem {
                    slug: row.get(0)?,
                    difficulty: row.get(1)?,
                    topic: row.get(2)?,
                    subject: subject_from_column(row, 3)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?
        };
        let submissions = {
            let mut stmt = self.conn.prepare_cached(&stats_submissions_sql())?;
            stmt.query_map([], |row| {
                Ok(StatsSubmission {
                    id: row.get(0)?,
                    slug: row.get(1)?,
                    mode: row.get(2)?,
                    verdict: row.get(3)?,
                    day: row.get(4)?,
                    solve_time_seconds: row.get(5)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?
        };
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
        assert!(!stats_submissions_sql().contains("code"));
        assert!(!stats_submissions_sql().contains("submission_cases"));
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        let submissions = plan(&store, &stats_submissions_sql());
        assert!(!submissions.contains("TEMP B-TREE"), "{submissions}");
        assert!(!submissions.contains("submission_cases"), "{submissions}");
        let problems = plan(&store, STATS_PROBLEMS_SQL);
        assert!(!problems.contains("TEMP B-TREE"), "{problems}");
    }
}
