//! When a flashcard comes back, and what is left of a session: pure functions of the answers. They
//! know nothing of the store; the days they are given are already those of the user.
//!
//! The days are the problems' (M4, [`crate::reviews::rule`]): a right answer brings a card back on
//! day 1, 3, 7 and 30, and a right answer on day 30 masters it. A wrong one brings it back at once,
//! before the session ends, and starts its days again: the next right answer is day 1 (S7).

use std::collections::HashMap;

use crate::reviews::rule::{FIRST, IfPassed, MASTERED, STEPS, day_after, next_step};
use crate::store::{CardAnswer, Date, Moment};

/// Where a card stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Standing {
    /// It was never answered.
    New,
    /// It comes back on a later day.
    Coming,
    /// Its day has come, or its last answer was wrong.
    Due,
    /// It was answered right on day 30: it does not come back.
    Mastered,
}

/// What [`review`] says of a card.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CardReview {
    pub standing: Standing,
    /// When it comes back, or came: only [`Standing::Coming`] and [`Standing::Due`] have one. A
    /// card answered wrong comes back on the day of that answer.
    pub day: Option<Date>,
    /// How many days from today `day` is; negative when late.
    pub days: Option<i64>,
    /// The step its last right answer put it on, an index into [`STEPS`] (0 to 3, Day 1 to Day
    /// 30); `None` when it is new, its last answer was wrong, or it is mastered.
    pub step: Option<u32>,
    /// Its last answer was right (S7). A new card is not known.
    pub known: bool,
    /// What a right answer today gives: the days until it comes back, or mastered.
    pub if_right: IfPassed,
    /// Its last answer.
    pub last: Option<Moment>,
    /// How many times it was answered.
    pub answers: usize,
}

/// A card's answers so far, one after another.
#[derive(Clone, Copy)]
struct Walk {
    step: usize,
    /// The last answer: when, and whether it was right.
    last: Option<(Moment, bool)>,
}

impl Walk {
    /// The day it comes back.
    fn date(&self) -> Option<Date> {
        match self.last? {
            (when, false) => Some(when.day),
            (when, true) => day_after(when.day, self.step),
        }
    }

    fn answered(&mut self, when: Moment, right: bool) {
        self.step = if right {
            let fresh = !matches!(self.last, Some((_, true)));
            let on_time = self.date().is_some_and(|day| day <= when.day);
            next_step(self.step, fresh, on_time)
        } else {
            FIRST
        };
        self.last = Some((when, right));
    }
}

/// Where a card stands `today`, from its `answers`, oldest first.
pub fn review(answers: &[CardAnswer], today: Date) -> CardReview {
    let mut walk = Walk {
        step: FIRST,
        last: None,
    };
    for answer in answers {
        walk.answered(answer.when, answer.right);
    }
    let day = walk.date();
    let known = matches!(walk.last, Some((_, true)));
    let standing = match day {
        _ if walk.last.is_none() => Standing::New,
        None => Standing::Mastered,
        Some(day) if day <= today => Standing::Due,
        Some(_) => Standing::Coming,
    };
    let mut right_today = walk;
    right_today.answered(
        Moment {
            at: walk.last.map_or(0, |(when, _)| when.at),
            day: today,
        },
        true,
    );
    CardReview {
        standing,
        day,
        days: day.map(|day| day.days_since(today)),
        step: (known && walk.step < MASTERED).then_some(walk.step as u32),
        known,
        if_right: match STEPS.get(right_today.step) {
            Some(days) => IfPassed::Days(*days),
            None => IfPassed::Mastered,
        },
        last: walk.last.map(|(when, _)| when),
        answers: answers.len(),
    }
}

/// What is left of a session of `cards` (its ids, in order) after `answers` (each a card and
/// whether it was right, oldest first): the cards to answer still, in the order to show them.
/// Those never answered come first, in the session's order; then those whose last answer was
/// wrong, in the order of those answers, so a wrong card comes back before the session ends. A
/// card whose last answer was right is done. The session is over when nothing is left.
pub fn pending<'a>(
    cards: &'a [String],
    answers: impl IntoIterator<Item = (&'a str, bool)>,
) -> Vec<&'a str> {
    // Each card's last answer, by its place among them.
    let mut last: HashMap<&str, (usize, bool)> = HashMap::new();
    for (at, (card, right)) in answers.into_iter().enumerate() {
        last.insert(card, (at, right));
    }
    let mut again: Vec<(usize, &str)> = Vec::new();
    let mut left = Vec::new();
    for card in cards {
        match last.get(card.as_str()) {
            None => left.push(card.as_str()),
            Some((at, false)) => again.push((*at, card.as_str())),
            Some((_, true)) => {}
        }
    }
    again.sort_unstable();
    left.extend(again.into_iter().map(|(_, card)| card));
    left
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn day(n: i64) -> Date {
        Date::new(2027, 1, 1).unwrap().plus_days(n)
    }

    /// An answer on day `n` after 1 January 2027.
    fn on(n: i64, right: bool) -> CardAnswer {
        CardAnswer {
            session: 1,
            card: "a".into(),
            right,
            when: Moment {
                at: n * 86_400_000,
                day: day(n),
            },
        }
    }

    #[test]
    fn a_new_card_is_not_known_and_has_no_day() {
        let new = review(&[], day(0));
        assert_eq!(new.standing, Standing::New);
        assert_eq!((new.day, new.step, new.known), (None, None, false));
        assert_eq!(new.if_right, IfPassed::Days(1));
    }

    #[test]
    fn right_answers_on_their_days_come_back_on_day_1_3_7_and_30_then_never() {
        let mut answers = Vec::new();
        let mut today = 0;
        for (step, days) in [1, 3, 7, 30].into_iter().enumerate() {
            answers.push(on(today, true));
            let card = review(&answers, day(today));
            assert_eq!(card.standing, Standing::Coming);
            assert_eq!(card.day, Some(day(today + days)), "step {step}");
            assert_eq!(card.step, Some(step as u32));
            assert!(card.known);
            today += days;
            assert_eq!(review(&answers, day(today)).standing, Standing::Due);
        }
        assert_eq!(review(&answers, day(today)).if_right, IfPassed::Mastered);
        answers.push(on(today, true));
        let card = review(&answers, day(today));
        assert_eq!(
            (card.standing, card.day, card.step),
            (Standing::Mastered, None, None)
        );
        assert!(card.known);
    }

    #[test]
    fn a_wrong_answer_is_due_at_once_and_starts_the_days_again() {
        let answers = [on(0, true), on(1, true), on(4, false)];
        let card = review(&answers, day(4));
        assert_eq!((card.standing, card.day), (Standing::Due, Some(day(4))));
        assert!(!card.known);
        assert_eq!(card.if_right, IfPassed::Days(1));
        // Still due the next day, until it is answered right.
        assert_eq!(review(&answers, day(9)).days, Some(-5));
        let answers = [on(0, true), on(1, true), on(4, false), on(4, true)];
        let card = review(&answers, day(4));
        assert_eq!((card.day, card.step), (Some(day(5)), Some(0)));
    }

    #[test]
    fn a_right_answer_before_its_day_starts_the_same_gap_again() {
        let answers = [on(0, true), on(1, true), on(2, true)];
        let card = review(&answers, day(2));
        // Day 3 from the second answer would be day 4; answered on day 2, it is day 5.
        assert_eq!((card.step, card.day), (Some(1), Some(day(5))));
    }

    #[test]
    fn a_session_shows_the_new_cards_then_the_wrong_ones_again() {
        let cards: Vec<String> = ["a", "b", "c"].map(String::from).to_vec();
        assert_eq!(pending(&cards, []), ["a", "b", "c"]);
        assert_eq!(pending(&cards, [("a", false)]), ["b", "c", "a"]);
        assert_eq!(
            pending(&cards, [("a", false), ("b", true), ("c", false)]),
            ["a", "c"]
        );
        assert_eq!(
            pending(
                &cards,
                [("a", false), ("b", true), ("c", false), ("a", true)]
            ),
            ["c"]
        );
        assert!(
            pending(
                &cards,
                [
                    ("a", false),
                    ("b", true),
                    ("c", false),
                    ("a", true),
                    ("c", true)
                ]
            )
            .is_empty()
        );
    }

    /// A sequence of answers, each a number of days after the one before (0 for the same day)
    /// and whether it was right.
    fn answers() -> impl Strategy<Value = Vec<(i64, bool)>> {
        proptest::collection::vec(
            (prop_oneof![3 => Just(0_i64), 7 => 0_i64..40], any::<bool>()),
            0..30,
        )
    }

    proptest! {
        /// After every answer: a wrong one is due that day and not known, and the next right
        /// answer is day 1 again; a right one is known and comes back one step on from where it
        /// was when answered on or after its day, at the same step before it, and on day 1 when it
        /// was new or wrong last; a right answer at day 30 on its day masters it.
        #[test]
        fn a_card_comes_back_as_its_answers_say(steps in answers()) {
            let mut answers = Vec::new();
            let mut today = 0;
            let mut before = review(&answers, day(today));
            for (gap, right) in steps {
                today += gap;
                let was = review(&answers, day(today));
                answers.push(on(today, right));
                let now = review(&answers, day(today));
                prop_assert_eq!(now.known, right);
                prop_assert_eq!(now.answers, answers.len());
                if !right {
                    prop_assert_eq!(now.standing, Standing::Due);
                    prop_assert_eq!(now.day, Some(day(today)));
                    prop_assert_eq!(now.step, None);
                    prop_assert_eq!(now.if_right, IfPassed::Days(1));
                } else {
                    // What it said a right answer today would give is what it gave.
                    match was.if_right {
                        IfPassed::Days(days) => {
                            prop_assert_eq!(now.standing, Standing::Coming);
                            prop_assert_eq!(now.day, Some(day(today + i64::from(days))));
                        }
                        IfPassed::Mastered => {
                            prop_assert_eq!(now.standing, Standing::Mastered);
                            prop_assert_eq!(now.day, None);
                        }
                    }
                    let step = now.step.map_or(STEPS.len(), |s| s as usize);
                    let expected = match (before.known, was.step, was.standing) {
                        // New, or wrong last: day 1.
                        (false, _, _) => 0,
                        (true, _, Standing::Mastered) => STEPS.len(),
                        (true, Some(at), Standing::Due) => (at as usize + 1).min(STEPS.len()),
                        (true, Some(at), _) => at as usize,
                        (true, None, standing) => {
                            prop_assert!(false, "a known card off the steps: {standing:?}");
                            0
                        }
                    };
                    prop_assert_eq!(step, expected);
                }
                // A known card is never due before its day.
                if now.known {
                    prop_assert!(now.standing != Standing::Due);
                }
                before = now;
            }
        }

        /// Whatever the answers, a session is over exactly when every card's last answer in it is
        /// right, a card answered wrong is left until it is answered right, and what is left is
        /// the cards not answered right, each once.
        #[test]
        fn a_wrong_card_comes_back_before_the_session_ends(
            size in 1_usize..8,
            picks in proptest::collection::vec((any::<proptest::sample::Index>(), any::<bool>()), 0..40),
        ) {
            let cards: Vec<String> = (0..size).map(|n| format!("c{n}")).collect();
            let mut answers: Vec<(&str, bool)> = Vec::new();
            for (pick, right) in picks {
                let left = pending(&cards, answers.iter().copied());
                if left.is_empty() {
                    break;
                }
                // Any card left may be answered; the first is the one a session shows next.
                let card = left[pick.index(left.len())];
                answers.push((card, right));
                let after = pending(&cards, answers.iter().copied());
                prop_assert_eq!(after.contains(&card), !right);
                if !right {
                    prop_assert_eq!(after.last(), Some(&card));
                }
            }
            let left = pending(&cards, answers.iter().copied());
            let mut seen = std::collections::HashSet::new();
            for card in &left {
                prop_assert!(seen.insert(*card));
            }
            for card in &cards {
                let last = answers.iter().rev().find(|(c, _)| c == card).map(|(_, r)| *r);
                prop_assert_eq!(left.contains(&card.as_str()), last != Some(true));
            }
        }
    }
}
