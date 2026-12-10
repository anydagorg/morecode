//! `submissions` and `submission_cases`: every Run and Submit, with the result of each case.

use rusqlite::{OptionalExtension, Row, params};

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

impl Store {
    /// Record a submission and its cases in one transaction; returns its id.
    /// Ids only grow, so id order is the order submissions were recorded in.
    pub fn insert_submission(&self, new: &NewSubmission, cases: &[CaseResult]) -> Result<i64> {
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
        let tx = self.write()?;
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
                self.now_ms(),
            ],
        )?;
        let id = tx.last_insert_rowid();
        {
            let mut insert = tx.prepare(
                "INSERT INTO submission_cases (submission, case_index, name, verdict, time_ns, \
                 memory_kb, input, expected, output, stderr) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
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
                ])?;
            }
        }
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

    /// Submissions, oldest first: those of `slug`, or all of them.
    pub fn submissions(&self, slug: Option<&str>) -> Result<Vec<Submission>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT {SUBMISSION_COLUMNS} FROM submissions \
             WHERE ?1 IS NULL OR slug = ?1 ORDER BY id"
        ))?;
        let rows = stmt
            .query_map([slug], submission_from_row)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// The cases of a submission, in the order they ran.
    pub fn submission_cases(&self, submission: i64) -> Result<Vec<CaseResult>> {
        let mut stmt = self.conn.prepare_cached(
            "SELECT name, verdict, time_ns, memory_kb, input, expected, output, stderr \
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
                })
            })?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }
}
