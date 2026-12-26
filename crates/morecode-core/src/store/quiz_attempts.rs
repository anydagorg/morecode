//! `quiz_attempts`: one row for each quiz taken to the end, with the choice picked for each
//! question and how many were right (S8).
//!
//! A row names the quiz by its slug and no table, so a quiz that leaves every pack keeps its
//! attempts. The best score is worked out from the attempts each time and never stored: the
//! attempt with the most right for its number of questions, the first of equals. An attempt passes
//! at [`PASS_PERCENT`] or more.

use std::collections::BTreeMap;

use rusqlite::{Row, params};

use super::Store;
use super::clock::{Date, local_date_sql};
use super::error::Result;

/// The share of right answers, in percent, at which a quiz is passed: 8 of 10 or more.
pub const PASS_PERCENT: u32 = 80;

/// Whether `score` right of `questions` passes: [`PASS_PERCENT`] or more of them right.
pub fn passes(score: u32, questions: u32) -> bool {
    questions > 0 && u64::from(score) * 100 >= u64::from(questions) * u64::from(PASS_PERCENT)
}

/// One quiz taken to the end.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuizAttempt {
    pub id: i64,
    /// The quiz's slug.
    pub quiz: String,
    /// The choice picked for each question, from 0, in the quiz's order.
    pub answers: Vec<u32>,
    /// How many questions were answered right.
    pub score: u32,
    /// How many questions the quiz had.
    pub questions: u32,
    /// When it was taken, in milliseconds since the Unix epoch.
    pub taken_at: i64,
}

impl QuizAttempt {
    /// Whether it passed ([`passes`]).
    pub fn passed(&self) -> bool {
        passes(self.score, self.questions)
    }

    /// Whether it scored more than `other`, for their numbers of questions.
    pub fn beats(&self, other: &Self) -> bool {
        u64::from(self.score) * u64::from(other.questions)
            > u64::from(other.score) * u64::from(self.questions)
    }
}

/// What the attempts at one quiz come to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuizRecord {
    /// How many times it was taken.
    pub attempts: u32,
    /// The best attempt: the most right for its number of questions, the first of equals.
    pub best: QuizAttempt,
    /// The last attempt.
    pub last: QuizAttempt,
}

impl QuizRecord {
    /// The record of `attempts`, oldest first; `None` when there is none.
    pub fn of(attempts: &[QuizAttempt]) -> Option<Self> {
        let first = attempts.first()?;
        let mut best = first;
        for attempt in attempts {
            if attempt.beats(best) {
                best = attempt;
            }
        }
        Some(Self {
            attempts: u32::try_from(attempts.len()).unwrap_or(u32::MAX),
            best: best.clone(),
            last: attempts.last().unwrap_or(first).clone(),
        })
    }
}

fn attempt(row: &Row<'_>) -> rusqlite::Result<QuizAttempt> {
    let answers: String = row.get(2)?;
    let answers = serde_json::from_str(&answers).map_err(|error| {
        rusqlite::Error::FromSqlConversionFailure(2, rusqlite::types::Type::Text, Box::new(error))
    })?;
    Ok(QuizAttempt {
        id: row.get(0)?,
        quiz: row.get(1)?,
        answers,
        score: row.get(3)?,
        questions: row.get(4)?,
        taken_at: row.get(5)?,
    })
}

const COLUMNS: &str = "id, quiz, answers, score, questions, taken_at";

impl Store {
    /// Records an attempt at the quiz `quiz`, taken now: `answers` are the choices picked, and
    /// `score` of the `questions` were right.
    pub fn record_quiz_attempt(
        &self,
        quiz: &str,
        answers: &[u32],
        score: u32,
        questions: u32,
    ) -> Result<QuizAttempt> {
        let tx = self.write()?;
        // Read after the lock is taken, so times follow the order of the writes.
        let taken_at = self.now_ms();
        let encoded = serde_json::to_string(answers).expect("numbers encode");
        tx.execute(
            "INSERT INTO quiz_attempts (quiz, answers, score, questions, taken_at) \
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![quiz, encoded, score, questions, taken_at],
        )?;
        let id = tx.last_insert_rowid();
        tx.commit()?;
        Ok(QuizAttempt {
            id,
            quiz: quiz.to_owned(),
            answers: answers.to_vec(),
            score,
            questions,
            taken_at,
        })
    }

    /// Every attempt at the quiz `quiz`, oldest first.
    pub fn quiz_attempts(&self, quiz: &str) -> Result<Vec<QuizAttempt>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT {COLUMNS} FROM quiz_attempts WHERE quiz = ?1 ORDER BY id"
        ))?;
        let attempts = stmt
            .query_map([quiz], attempt)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(attempts)
    }

    /// The calendar day, where the user is, of the quizzes taken: one date for each quiz on each day
    /// it was taken, however often, in no order.
    pub fn quiz_days(&self) -> Result<Vec<Date>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT DISTINCT {}, quiz FROM quiz_attempts",
            local_date_sql("taken_at")
        ))?;
        let days = stmt
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(days)
    }

    /// The record of every quiz taken at least once, by slug, quizzes that no pack has included.
    pub fn quiz_records(&self) -> Result<BTreeMap<String, QuizRecord>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT {COLUMNS} FROM quiz_attempts ORDER BY quiz, id"
        ))?;
        let attempts: Vec<QuizAttempt> = stmt
            .query_map([], attempt)?
            .collect::<rusqlite::Result<_>>()?;
        let mut by_quiz: BTreeMap<String, Vec<QuizAttempt>> = BTreeMap::new();
        for attempt in attempts {
            by_quiz
                .entry(attempt.quiz.clone())
                .or_default()
                .push(attempt);
        }
        Ok(by_quiz
            .into_iter()
            .filter_map(|(quiz, attempts)| Some((quiz, QuizRecord::of(&attempts)?)))
            .collect())
    }
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn taken(id: i64, score: u32, questions: u32) -> QuizAttempt {
        QuizAttempt {
            id,
            quiz: "q".to_owned(),
            answers: Vec::new(),
            score,
            questions,
            taken_at: id,
        }
    }

    #[test]
    fn eight_of_ten_passes_and_seven_does_not() {
        assert!(passes(8, 10));
        assert!(passes(10, 10));
        assert!(!passes(7, 10));
        assert!(passes(4, 5));
        assert!(!passes(3, 5));
        assert!(!passes(0, 0));
    }

    #[test]
    fn the_best_is_the_first_of_the_highest_scores() {
        let attempts = [
            taken(1, 6, 10),
            taken(2, 9, 10),
            taken(3, 9, 10),
            taken(4, 7, 10),
        ];
        let record = QuizRecord::of(&attempts).unwrap();
        assert_eq!(record.attempts, 4);
        assert_eq!(record.best.id, 2);
        assert_eq!(record.last.id, 4);
        // Scores of quizzes of other lengths compare by their share.
        let record = QuizRecord::of(&[taken(1, 4, 5), taken(2, 7, 10), taken(3, 9, 10)]).unwrap();
        assert_eq!(record.best.id, 3);
        assert_eq!(QuizRecord::of(&[]), None);
    }

    proptest! {
        /// A score passes exactly when it is 80 % of the questions or more.
        #[test]
        fn a_score_passes_at_eighty_percent(questions in 1_u32..200, score in 0_u32..200) {
            let score = score.min(questions);
            let share = f64::from(score) / f64::from(questions);
            prop_assert_eq!(passes(score, questions), share >= 0.8 - 1e-12);
        }

        /// No attempt beats the best, and none before it is as good.
        #[test]
        fn no_attempt_beats_the_best(
            scores in proptest::collection::vec((0_u32..=10, 1_u32..=10), 1..20)
        ) {
            let attempts: Vec<QuizAttempt> = (1..)
                .zip(&scores)
                .map(|(id, &(score, questions))| taken(id, score.min(questions), questions))
                .collect();
            let record = QuizRecord::of(&attempts).unwrap();
            for attempt in &attempts {
                prop_assert!(!attempt.beats(&record.best));
                if attempt.id < record.best.id {
                    prop_assert!(record.best.beats(attempt));
                }
            }
        }
    }
}
