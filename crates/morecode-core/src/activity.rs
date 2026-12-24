//! What was done on each day, and the streak: the problems solved, the reviews done, the lessons
//! read, the cards answered and the quizzes taken. Nothing here is stored: every number is counted
//! from rows that are, the Submits (as [`crate::reviews`] reads them), the lesson read marks, the
//! card answers and the quiz attempts. See `docs/architecture/core.md`.
//!
//! Days are the user's local days, as the reviews' are, and "today" is the store's clock's.

use std::collections::{BTreeMap, BTreeSet, HashMap};

use crate::reviews::rule;
use crate::store::{Date, Difficulty, Store, StoreError};

/// How many weeks are shown when none is asked for.
pub const DEFAULT_WEEKS: u32 = 16;

/// The most weeks that can be asked for.
pub const MAX_WEEKS: u32 = 53;

/// How many cards weigh as much as one other thing in [`Counts::amount`]: a card takes seconds.
pub const CARDS_PER_THING: usize = 10;

/// Why the activity is not given.
#[derive(Debug, thiserror::Error)]
pub enum ActivityError {
    #[error("`weeks` is {0}: ask for 1 to {MAX_WEEKS} weeks")]
    Weeks(u32),
    #[error(transparent)]
    Store(#[from] StoreError),
}

/// What was done on one day.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Counts {
    /// Problems solved: an accepted Submit of a problem that was not solved before.
    pub solved: usize,
    /// Reviews done: an accepted Submit of a problem that was due, as [`crate::reviews`] counts it.
    pub reviewed: usize,
    /// Lessons read: the read marks set that day, one for each lesson that is marked.
    pub read: usize,
    /// Cards answered, right or wrong: each once, however often it came back that day.
    pub cards: usize,
    /// Quizzes taken to the end: each once, however often it was taken that day.
    pub quizzes: usize,
}

impl Counts {
    /// How much was done that day, as a heat map draws it: one for each solve, review, lesson and
    /// quiz, and one for every [`CARDS_PER_THING`] cards or part of them. Zero only for a day with
    /// nothing done.
    pub fn amount(self) -> usize {
        self.solved
            + self.reviewed
            + self.read
            + self.quizzes
            + self.cards.div_ceil(CARDS_PER_THING)
    }
}

/// One thing done, on a day.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Done {
    Solved,
    Reviewed,
    Read,
    Card,
    Quiz,
}

/// One day of the answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Day {
    pub date: Date,
    pub counts: Counts,
}

/// The run of days with something done.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Streak {
    /// Days in the run that reaches today, or yesterday while today has nothing yet: "one more
    /// today keeps it" holds until midnight. Zero when it reached neither.
    pub current: u32,
    /// The longest run there ever was, of all the days there are, not only those listed. Never
    /// less than `current`.
    pub longest: u32,
    /// Something was done today.
    pub today_done: bool,
}

/// The last `weeks` weeks, day by day, and the streak.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Activity {
    /// `weeks` times seven days, oldest first, the last one today.
    pub days: Vec<Day>,
    pub streak: Streak,
}

/// Count what was done on each day, from the things done, `weeks` weeks back from `today`. Pure.
pub fn count(done: impl IntoIterator<Item = (Date, Done)>, today: Date, weeks: u32) -> Activity {
    let mut by_day: BTreeMap<Date, Counts> = BTreeMap::new();
    for (day, what) in done {
        let counts = by_day.entry(day).or_default();
        match what {
            Done::Solved => counts.solved += 1,
            Done::Reviewed => counts.reviewed += 1,
            Done::Read => counts.read += 1,
            Done::Card => counts.cards += 1,
            Done::Quiz => counts.quizzes += 1,
        }
    }
    let first = today.plus_days(1 - 7 * i64::from(weeks));
    let days = (0..7 * i64::from(weeks))
        .map(|at| {
            let date = first.plus_days(at);
            Day {
                date,
                counts: by_day.get(&date).copied().unwrap_or_default(),
            }
        })
        .collect();
    Activity {
        days,
        streak: streak(&by_day.keys().copied().collect(), today),
    }
}

/// The streak of the days that have something done, as of `today`.
fn streak(done: &BTreeSet<Date>, today: Date) -> Streak {
    let mut longest = 0u32;
    let mut run = 0u32;
    let mut before: Option<Date> = None;
    for &day in done {
        run = if before.is_some_and(|before| day.days_since(before) == 1) {
            run + 1
        } else {
            1
        };
        longest = longest.max(run);
        before = Some(day);
    }
    let today_done = done.contains(&today);
    // Counting back from today, or from yesterday when today has nothing yet. A day after today
    // (a clock that went back) is no part of it.
    let mut day = if today_done {
        today
    } else {
        today.plus_days(-1)
    };
    let mut current = 0u32;
    while done.contains(&day) {
        current += 1;
        day = day.plus_days(-1);
    }
    Streak {
        current,
        longest: longest.max(current),
        today_done,
    }
}

/// What was done on each of the last `weeks` weeks (1 to [`MAX_WEEKS`]), and the streak, as the
/// store has it now.
pub fn activity(store: &Store, weeks: u32) -> Result<Activity, ActivityError> {
    if !(1..=MAX_WEEKS).contains(&weeks) {
        return Err(ActivityError::Weeks(weeks));
    }
    let today = store.local_today()?;
    let difficulties: HashMap<String, Difficulty> = store
        .problems()?
        .into_iter()
        .map(|problem| (problem.slug, problem.difficulty))
        .collect();
    let mut done = Vec::new();
    for (slug, history) in store.review_histories()? {
        // A problem that left its pack keeps its history; its difficulty is unknown, and only
        // decides what a struggle is.
        let difficulty = difficulties
            .get(&slug)
            .copied()
            .unwrap_or(Difficulty::Medium);
        for (at, solve) in rule::solves(&history, difficulty).into_iter().enumerate() {
            if at == 0 {
                done.push((solve.when.day, Done::Solved));
            } else if solve.reviewed {
                done.push((solve.when.day, Done::Reviewed));
            }
        }
    }
    done.extend(
        store
            .lesson_read_days()?
            .into_iter()
            .map(|day| (day, Done::Read)),
    );
    done.extend(
        store
            .card_answer_days()?
            .into_iter()
            .map(|day| (day, Done::Card)),
    );
    done.extend(store.quiz_days()?.into_iter().map(|day| (day, Done::Quiz)));
    Ok(count(done, today, weeks))
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn date(offset: i64) -> Date {
        Date::new(2026, 12, 16).unwrap().plus_days(offset)
    }

    fn streak_of(offsets: &[i64], today: i64) -> Streak {
        count(
            offsets.iter().map(|&at| (date(at), Done::Read)),
            date(today),
            1,
        )
        .streak
    }

    #[test]
    fn a_run_that_reached_yesterday_is_still_current() {
        let streak = streak_of(&[-3, -2, -1], 0);
        assert_eq!(
            (streak.current, streak.longest, streak.today_done),
            (3, 3, false)
        );
        let streak = streak_of(&[-3, -2, -1, 0], 0);
        assert_eq!(
            (streak.current, streak.longest, streak.today_done),
            (4, 4, true)
        );
    }

    #[test]
    fn a_day_with_nothing_breaks_the_run() {
        let streak = streak_of(&[-9, -8, -7, -6, -2], 0);
        assert_eq!((streak.current, streak.longest), (0, 4));
        let streak = streak_of(&[-9, -8, -7, -6, -3, -2, 0], 0);
        assert_eq!((streak.current, streak.longest), (1, 4));
        assert_eq!(streak_of(&[], 0).longest, 0);
    }

    #[test]
    fn the_days_are_oldest_first_and_end_today() {
        let found = count([(date(0), Done::Solved)], date(0), 2);
        assert_eq!(found.days.len(), 14);
        assert_eq!(found.days[0].date, date(-13));
        assert_eq!(found.days[13].date, date(0));
        assert_eq!(found.days[13].counts.solved, 1);
    }

    #[test]
    fn cards_weigh_a_tenth_of_the_rest_and_one_is_enough_for_the_day() {
        let amount = |cards| {
            Counts {
                cards,
                ..Counts::default()
            }
            .amount()
        };
        assert_eq!([0, 1, 10, 11, 45].map(amount), [0, 1, 1, 2, 5]);
        let all = Counts {
            solved: 1,
            reviewed: 1,
            read: 1,
            cards: 12,
            quizzes: 1,
        };
        assert_eq!(all.amount(), 6);
    }

    const KINDS: [Done; 5] = [
        Done::Solved,
        Done::Reviewed,
        Done::Read,
        Done::Card,
        Done::Quiz,
    ];

    proptest! {
        #[test]
        fn the_counts_add_up_to_the_events_and_the_longest_run_is_never_the_shorter(
            done in proptest::collection::vec((-400i64..3, 0usize..5), 0..80),
            weeks in 1u32..=MAX_WEEKS,
        ) {
            let done: Vec<(Date, Done)> = done
                .into_iter()
                .map(|(at, what)| (date(at), KINDS[what]))
                .collect();
            let found = count(done.iter().copied(), date(0), weeks);
            prop_assert_eq!(found.days.len(), 7 * weeks as usize);
            for pair in found.days.windows(2) {
                prop_assert_eq!(pair[1].date.days_since(pair[0].date), 1);
            }
            for (what, of) in [
                (Done::Solved, (|c: Counts| c.solved) as fn(Counts) -> usize),
                (Done::Reviewed, |c| c.reviewed),
                (Done::Read, |c| c.read),
                (Done::Card, |c| c.cards),
                (Done::Quiz, |c| c.quizzes),
            ] {
                let first = found.days[0].date;
                let expected = done
                    .iter()
                    .filter(|&&(day, kind)| kind == what && day >= first && day <= date(0))
                    .count();
                let counted: usize = found.days.iter().map(|day| of(day.counts)).sum();
                prop_assert_eq!(counted, expected);
            }
            prop_assert!(found.streak.longest >= found.streak.current);
            let days: BTreeSet<Date> = done.iter().map(|&(day, _)| day).collect();
            // A day the map leaves blank is a day the streak does not count, and the other way.
            for day in &found.days {
                prop_assert_eq!(day.counts.amount() > 0, days.contains(&day.date));
            }
            // The streak against counting it the slow way.
            let mut back = if days.contains(&date(0)) { 0 } else { -1 };
            let mut current = 0;
            while days.contains(&date(back)) {
                current += 1;
                back -= 1;
            }
            prop_assert_eq!(found.streak.current, current);
            prop_assert_eq!(found.streak.today_done, days.contains(&date(0)));
        }
    }
}
