//! What the review queue is worked out from: the Submits, what was opened on the way, the reviews
//! started and the dates set by hand. The rule that reads them is [`crate::reviews`]; this is
//! storage only.
//!
//! Every moment comes with the calendar day it was where the user is, as SQLite gives it, so the
//! rule needs no time zone.

use std::collections::HashMap;

use rusqlite::{Params, Row, params};

use super::Store;
use super::clock::{Date, local_date_sql};
use super::error::Result;

text_enum! {
    /// What happened in an attempt, beside its submissions.
    Happened {
        /// A review was started, with an empty editor.
        ReviewStarted => "review_started",
        Hint => "hint",
        Solution => "solution",
        /// The code of a submission, or code that was never run.
        Submission => "submission",
    }
}

/// When something happened.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Moment {
    /// Milliseconds since the Unix epoch.
    pub at: i64,
    /// The calendar day it was then, where the user is.
    pub day: Date,
}

/// A recorded Submit.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Submitted {
    pub when: Moment,
    /// As the judge names it.
    pub verdict: String,
    /// How long it took, for an accepted one that carried a time.
    pub seconds: Option<u64>,
}

/// Something that happened in an attempt.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AttemptEvent {
    pub when: Moment,
    pub what: Happened,
    /// Of [`Happened::Submission`]: when the code that was opened was recorded.
    pub made: Option<Moment>,
}

/// What a user chooses for a problem's next date.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DateChoice {
    /// This day, until the next solve.
    Day(Date),
    /// It does not come back, until this is changed.
    Never,
    /// What the rule says.
    Auto,
}

/// A choice, and when it was made.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct DateSet {
    pub when: Moment,
    pub choice: DateChoice,
}

/// Everything the review of one problem depends on, each list oldest first.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ReviewHistory {
    pub submits: Vec<Submitted>,
    pub events: Vec<AttemptEvent>,
    pub dates: Vec<DateSet>,
}

/// A review that has just been started.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct StartedReview {
    /// Where the draft is kept, if it was never run.
    pub kept: Option<i64>,
}

fn submits_sql(one: bool) -> String {
    // Every column is in the index `submits_by_slug`, so neither the code nor the cases are read.
    format!(
        "SELECT slug, created_at, {}, verdict, solve_time_seconds FROM submissions \
         WHERE mode = 'submit'{} ORDER BY slug, created_at, id",
        local_date_sql("created_at"),
        of_one(one),
    )
}

fn events_sql(one: bool) -> String {
    format!(
        "SELECT slug, at, {}, what, made_at, {} FROM attempt_events \
         WHERE 1{} ORDER BY slug, id",
        local_date_sql("at"),
        local_date_sql("made_at"),
        of_one(one),
    )
}

fn dates_sql(one: bool) -> String {
    format!(
        "SELECT slug, set_at, {}, choice, day FROM review_dates WHERE 1{} ORDER BY slug, id",
        local_date_sql("set_at"),
        of_one(one),
    )
}

fn of_one(one: bool) -> &'static str {
    if one { " AND slug = ?1" } else { "" }
}

fn moment(row: &Row<'_>, at: usize) -> rusqlite::Result<Moment> {
    Ok(Moment {
        at: row.get(at)?,
        day: row.get(at + 1)?,
    })
}

fn submitted(row: &Row<'_>) -> rusqlite::Result<Submitted> {
    Ok(Submitted {
        when: moment(row, 1)?,
        verdict: row.get(3)?,
        seconds: row.get(4)?,
    })
}

fn attempt_event(row: &Row<'_>) -> rusqlite::Result<AttemptEvent> {
    let made_at: Option<i64> = row.get(4)?;
    Ok(AttemptEvent {
        when: moment(row, 1)?,
        what: row.get(3)?,
        made: made_at.map(|_| moment(row, 4)).transpose()?,
    })
}

fn date_set(row: &Row<'_>) -> rusqlite::Result<DateSet> {
    let choice: String = row.get(3)?;
    Ok(DateSet {
        when: moment(row, 1)?,
        choice: match choice.as_str() {
            "never" => DateChoice::Never,
            "auto" => DateChoice::Auto,
            _ => DateChoice::Day(row.get(4)?),
        },
    })
}

impl Store {
    /// What the review of `slug` depends on.
    pub fn review_history(&self, slug: &str) -> Result<ReviewHistory> {
        Ok(self
            .read_histories(true, [slug])?
            .remove(slug)
            .unwrap_or_default())
    }

    /// What the reviews depend on, by slug, of every problem that has any of it.
    pub fn review_histories(&self) -> Result<HashMap<String, ReviewHistory>> {
        self.read_histories(false, [])
    }

    fn read_histories(
        &self,
        one: bool,
        of: impl Params + Copy,
    ) -> Result<HashMap<String, ReviewHistory>> {
        let mut found: HashMap<String, ReviewHistory> = HashMap::new();
        self.each(&submits_sql(one), of, submitted, |slug, row| {
            found.entry(slug).or_default().submits.push(row);
        })?;
        self.each(&events_sql(one), of, attempt_event, |slug, row| {
            found.entry(slug).or_default().events.push(row);
        })?;
        self.each(&dates_sql(one), of, date_set, |slug, row| {
            found.entry(slug).or_default().dates.push(row);
        })?;
        Ok(found)
    }

    /// Reads every row of `sql`, whose first column is a slug.
    fn each<T>(
        &self,
        sql: &str,
        of: impl Params,
        read: fn(&Row<'_>) -> rusqlite::Result<T>,
        mut add: impl FnMut(String, T),
    ) -> Result<()> {
        let mut stmt = self.conn.prepare_cached(sql)?;
        let mut rows = stmt.query(of)?;
        while let Some(row) = rows.next()? {
            add(row.get(0)?, read(row)?);
        }
        Ok(())
    }

    /// Write down the date chosen for `slug`.
    pub fn set_review_date(&self, slug: &str, choice: DateChoice) -> Result<()> {
        let (choice, day) = match choice {
            DateChoice::Day(day) => ("day", Some(day)),
            DateChoice::Never => ("never", None),
            DateChoice::Auto => ("auto", None),
        };
        self.conn
            .prepare_cached(
                "INSERT INTO review_dates (slug, choice, day, set_at) VALUES (?1, ?2, ?3, ?4)",
            )?
            .execute(params![slug, choice, day, self.now_ms()])?;
        Ok(())
    }

    /// Start the review of `slug` if `starts` says so of its history and today, in **one
    /// transaction**: keep the draft if it was never run, remove it, and write the start down.
    /// `None` when it does not start, and then nothing has changed. `starts` is asked once the
    /// write lock is held, so of two clients at once the second sees the first one's start.
    pub fn start_review(
        &self,
        slug: &str,
        language: &str,
        starter: &str,
        starts: impl FnOnce(&ReviewHistory, Date) -> bool,
    ) -> Result<Option<StartedReview>> {
        let tx = self.write()?;
        let now = self.now_ms();
        if !starts(&self.review_history(slug)?, self.local_date(now)?) {
            return Ok(None);
        }
        let kept = self.keep_draft(slug, language, starter, now)?;
        self.delete_draft(slug, language)?;
        self.add_event(slug, Happened::ReviewStarted, None, now)?;
        tx.commit()?;
        Ok(Some(StartedReview { kept }))
    }

    /// Note that a hint, the solution, or code recorded at `made_at` was opened. The same thing is
    /// written once a day in an attempt: a second time would change nothing.
    pub fn note_opened(&self, slug: &str, what: Happened, made_at: Option<i64>) -> Result<()> {
        let tx = self.write()?;
        let now = self.now_ms();
        let noted: bool = self
            .conn
            .prepare_cached(&format!(
                "SELECT EXISTS (
                     SELECT 1 FROM attempt_events
                     WHERE slug = ?1 AND what = ?2 AND made_at IS ?3 AND {} = {}
                       AND id > coalesce((SELECT max(id) FROM attempt_events
                                          WHERE slug = ?1 AND what = 'review_started'), 0)
                       AND at > coalesce((SELECT max(created_at) FROM submissions
                                          WHERE slug = ?1 AND mode = 'submit'
                                            AND verdict = ?5), at - 1))",
                local_date_sql("at"),
                local_date_sql("?4"),
            ))?
            .query_row(
                params![slug, what, made_at, now, crate::progress::ACCEPTED],
                |row| row.get(0),
            )?;
        if !noted {
            self.add_event(slug, what, made_at, now)?;
        }
        tx.commit()?;
        Ok(())
    }

    fn add_event(&self, slug: &str, what: Happened, made_at: Option<i64>, now: i64) -> Result<()> {
        self.conn
            .prepare_cached(
                "INSERT INTO attempt_events (slug, what, made_at, at) VALUES (?1, ?2, ?3, ?4)",
            )?
            .execute(params![slug, what, made_at, now])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::DataDir;

    #[test]
    fn the_history_is_read_without_the_code() {
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        for one in [true, false] {
            let mut stmt = store
                .conn
                .prepare(&format!("EXPLAIN QUERY PLAN {}", submits_sql(one)))
                .unwrap();
            let nulls = std::iter::repeat_n(rusqlite::types::Null, stmt.parameter_count());
            let plan: Vec<String> = stmt
                .query_map(rusqlite::params_from_iter(nulls), |row| row.get(3))
                .unwrap()
                .collect::<rusqlite::Result<_>>()
                .unwrap();
            let plan = plan.join("\n");
            assert!(plan.contains("COVERING INDEX submits_by_slug"), "{plan}");
            assert!(!plan.contains("TEMP B-TREE"), "{plan}");
        }
    }
}
