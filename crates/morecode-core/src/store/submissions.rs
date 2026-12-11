//! `submissions` and `submission_cases`: every Run and Submit, with the result of each case.

use rusqlite::{OptionalExtension, Row, Transaction, params};

use super::Store;
use super::error::{Result, StoreError};

text_enum! {
    /// Whether the code was run on some cases or submitted against all of them.
    Mode {
        Run => "run",
        Submit => "submit",
    }
}

/// A submission to record.
#[derive(Debug, Clone, PartialEq)]
pub struct NewSubmission {
    pub slug: String,
    pub language: String,
    pub mode: Mode,
    pub code: String,
    /// The judge's verdict, as the judge names it.
    pub verdict: String,
    pub passed: u32,
    pub total: u32,
    pub runtime_ns: Option<u64>,
    pub memory_kb: Option<u64>,
    /// Runtime over the reference solution's on this machine: finite and not negative.
    /// `-0.0` is stored as `0.0`, as SQLite keeps no sign on zero.
    pub ref_ratio: Option<f64>,
    /// Why no case ran, for a run that produced no cases: a syntax error, a sandbox failure.
    pub error: Option<String>,
}

/// A recorded submission.
#[derive(Debug, Clone, PartialEq)]
pub struct Submission {
    pub id: i64,
    pub slug: String,
    pub language: String,
    pub mode: Mode,
    pub code: String,
    pub verdict: String,
    pub passed: u32,
    pub total: u32,
    pub runtime_ns: Option<u64>,
    pub memory_kb: Option<u64>,
    pub ref_ratio: Option<f64>,
    /// Why no case ran, if none did.
    pub error: Option<String>,
    /// Milliseconds since the Unix epoch.
    pub created_at: i64,
}

/// The result of one case of a submission. Cases are stored and read back in order.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct CaseResult {
    /// Which case: a pack case or a custom one.
    pub name: String,
    pub verdict: String,
    pub time_ns: Option<u64>,
    pub memory_kb: Option<u64>,
    pub input: Option<String>,
    pub expected: Option<String>,
    pub output: Option<String>,
    pub stderr: Option<String>,
    /// Why it did not pass: the traceback, the checker's reason or the limit.
    pub message: Option<String>,
}

const SUBMISSION_COLUMNS: &str = "id, slug, language, mode, code, verdict, passed, total, \
                                  runtime_ns, memory_kb, ref_ratio, error, created_at";

fn submission_from_row(row: &Row<'_>) -> rusqlite::Result<Submission> {
    Ok(Submission {
        id: row.get(0)?,
        slug: row.get(1)?,
        language: row.get(2)?,
        mode: row.get(3)?,
        code: row.get(4)?,
        verdict: row.get(5)?,
        passed: row.get(6)?,
        total: row.get(7)?,
        runtime_ns: row.get(8)?,
        memory_kb: row.get(9)?,
        ref_ratio: row.get(10)?,
        error: row.get(11)?,
        created_at: row.get(12)?,
    })
}

fn history_of_one_sql() -> String {
    format!(
        "SELECT {SUBMISSION_COLUMNS} FROM submissions WHERE slug = ?1 ORDER BY id DESC LIMIT ?2"
    )
}

fn history_of_all_sql() -> String {
    format!("SELECT {SUBMISSION_COLUMNS} FROM submissions ORDER BY id DESC LIMIT ?1")
}

/// Insert a submission and its cases inside `tx`; returns its id.
pub(super) fn insert_in(
    tx: &Transaction<'_>,
    new: &NewSubmission,
    cases: &[CaseResult],
    now: i64,
) -> Result<i64> {
    if new
        .ref_ratio
        .is_some_and(|ratio| !ratio.is_finite() || ratio < 0.0)
    {
        return Err(StoreError::Invalid {
            field: "ref_ratio",
            reason: "must be a finite number, not negative",
        });
    }
    // `-0.0 + 0.0` is `0.0`: what SQLite would read back anyway.
    let ref_ratio = new.ref_ratio.map(|ratio| ratio + 0.0);
    tx.execute(
        "INSERT INTO submissions (slug, language, mode, code, verdict, passed, total, \
         runtime_ns, memory_kb, ref_ratio, error, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            new.slug,
            new.language,
            new.mode,
            new.code,
            new.verdict,
            new.passed,
            new.total,
            new.runtime_ns,
            new.memory_kb,
            ref_ratio,
            new.error,
            now,
        ],
    )?;
    let id = tx.last_insert_rowid();
    let mut insert = tx.prepare_cached(
        "INSERT INTO submission_cases (submission, case_index, name, verdict, time_ns, \
         memory_kb, input, expected, output, stderr, message) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
    )?;
    for (index, case) in cases.iter().enumerate() {
        insert.execute(params![
            id,
            index as i64,
            case.name,
            case.verdict,
            case.time_ns,
            case.memory_kb,
            case.input,
            case.expected,
            case.output,
            case.stderr,
            case.message,
        ])?;
    }
    Ok(id)
}

impl Store {
    /// Record a submission and its cases in one transaction; returns its id.
    /// Ids only grow, so id order is the order submissions were recorded in.
    ///
    /// This leaves `progress` alone: a finished run is recorded with
    /// [`Store::record_submission`].
    pub fn insert_submission(&self, new: &NewSubmission, cases: &[CaseResult]) -> Result<i64> {
        let tx = self.write()?;
        let id = insert_in(&tx, new, cases, self.now_ms())?;
        tx.commit()?;
        Ok(id)
    }

    /// One submission.
    pub fn submission(&self, id: i64) -> Result<Option<Submission>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT {SUBMISSION_COLUMNS} FROM submissions WHERE id = ?1"
        ))?;
        Ok(stmt.query_row([id], submission_from_row).optional()?)
    }

    /// Submissions, **newest first**: those of `slug`, or of every problem; at most `limit` of
    /// them (the newest), or all. Both read an index: `submissions_by_slug` for one problem, the
    /// id for all.
    pub fn submissions(&self, slug: Option<&str>, limit: Option<u32>) -> Result<Vec<Submission>> {
        // SQLite reads a negative limit as none.
        let limit = limit.map_or(-1, i64::from);
        let rows = match slug {
            Some(slug) => self
                .conn
                .prepare_cached(&history_of_one_sql())?
                .query_map(params![slug, limit], submission_from_row)?
                .collect::<rusqlite::Result<_>>()?,
            None => self
                .conn
                .prepare_cached(&history_of_all_sql())?
                .query_map([limit], submission_from_row)?
                .collect::<rusqlite::Result<_>>()?,
        };
        Ok(rows)
    }

    /// The cases of a submission, in the order they ran.
    pub fn submission_cases(&self, submission: i64) -> Result<Vec<CaseResult>> {
        let mut stmt = self.conn.prepare_cached(
            "SELECT name, verdict, time_ns, memory_kb, input, expected, output, stderr, message \
             FROM submission_cases WHERE submission = ?1 ORDER BY case_index",
        )?;
        let rows = stmt
            .query_map([submission], |row| {
                Ok(CaseResult {
                    name: row.get(0)?,
                    verdict: row.get(1)?,
                    time_ns: row.get(2)?,
                    memory_kb: row.get(3)?,
                    input: row.get(4)?,
                    expected: row.get(5)?,
                    output: row.get(6)?,
                    stderr: row.get(7)?,
                    message: row.get(8)?,
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::DataDir;

    /// The plan SQLite picks for `sql`, one line per step.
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
    fn history_reads_use_an_index_and_sort_nothing() {
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        let one = plan(&store, &history_of_one_sql());
        assert!(
            one.contains("USING INDEX submissions_by_slug (slug=?)"),
            "{one}"
        );
        let all = plan(&store, &history_of_all_sql());
        assert!(all.starts_with("SCAN submissions"), "{all}");
        for plan in [one, all] {
            assert!(!plan.contains("TEMP B-TREE"), "{plan}");
        }
    }
}
