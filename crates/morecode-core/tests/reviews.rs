//! The acceptance tests of the review queue: the rule, then what it stands on in a store of its own
//! in a temporary directory.

mod catalog_common;

use std::path::Path;
use std::process::Command;
use std::sync::{Arc, Barrier};
use std::thread;

use catalog_common::{Spec, write_pack};
use morecode_core::catalog::{Catalog, Difficulty, PackDirs, SearchQuery};
use morecode_core::progress;
use morecode_core::reviews::rule::{A_DAY, STEPS, queue, review};
use morecode_core::reviews::{
    self, IfPassed, Opened, Review, ReviewError, Standing, Started, Struggle,
};
use morecode_core::store::{
    AttemptEvent, BLIND_SETTING, Clock, DataDir, Date, DateChoice, DateSet, Happened, ManualClock,
    Mode, Moment, NewSubmission, ReviewHistory, Store, Submitted,
};
use proptest::prelude::*;
use tempfile::TempDir;

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;
/// Thursday 10 December 2026, at noon UTC: the same day almost everywhere, so a test that moves by
/// whole days holds in whatever zone it runs.
const START: i64 = 1_796_860_800_000 + 12 * HOUR;

/// A user pack of an easy, a medium and a hard problem, and `bulk` more easy ones.
struct World {
    tmp: TempDir,
    clock: Arc<ManualClock>,
    store: Store,
    catalog: Catalog,
}

fn open(root: &Path, clock: &Arc<ManualClock>) -> Store {
    Store::open_with_clock(DataDir::new(root), clock.clone()).unwrap()
}

fn catalog(store: &Store) -> Catalog {
    let dirs = PackDirs {
        bundled: None,
        dev: None,
        user: store.data_dir().packs_dir(),
    };
    Catalog::load(dirs, store).unwrap()
}

fn spec(slug: &str, title: &str, difficulty: Difficulty) -> Spec {
    Spec {
        difficulty,
        ..catalog_common::spec(slug, title)
    }
}

impl World {
    fn new() -> Self {
        Self::with(&[
            spec("easy", "Easy", Difficulty::Easy),
            spec("medium", "Medium", Difficulty::Medium),
            spec("hard", "Hard", Difficulty::Hard),
        ])
    }

    fn with(specs: &[Spec]) -> Self {
        let tmp = TempDir::new().unwrap();
        let clock = Arc::new(ManualClock::new(START));
        let store = open(tmp.path(), &clock);
        write_pack(&store.data_dir().packs_dir(), "local", specs);
        let catalog = catalog(&store);
        Self {
            tmp,
            clock,
            store,
            catalog,
        }
    }

    /// A Submit or a Run with this verdict. Time passes: no two things happen at once.
    fn record(&self, slug: &str, mode: Mode, verdict: &str, seconds: Option<u64>) -> i64 {
        self.clock.advance(1000);
        let new = NewSubmission {
            slug: slug.into(),
            language: progress::LANGUAGE.into(),
            mode,
            code: format!("# {slug} {verdict}"),
            verdict: verdict.into(),
            passed: 1,
            total: 1,
            runtime_ns: None,
            memory_kb: None,
            ref_ratio: None,
            error: None,
            elapsed_seconds: seconds,
        };
        progress::record_submission(&self.store, &new, &[])
            .unwrap()
            .id
    }

    fn submit(&self, slug: &str, verdict: &str) -> i64 {
        self.record(slug, Mode::Submit, verdict, None)
    }

    fn solve(&self, slug: &str) -> Review {
        self.submit(slug, progress::ACCEPTED);
        self.review(slug)
    }

    fn solve_in(&self, slug: &str, seconds: u64) -> Review {
        self.record(slug, Mode::Submit, progress::ACCEPTED, Some(seconds));
        self.review(slug)
    }

    fn open(&self, slug: &str, what: Opened) {
        self.clock.advance(1000);
        reviews::note_opened(&self.store, slug, what).unwrap();
    }

    fn review(&self, slug: &str) -> Review {
        reviews::of(&self.store, &self.catalog, slug)
            .unwrap()
            .review
    }

    fn start(&self, slug: &str) -> Started {
        self.clock.advance(1000);
        reviews::start(&self.store, &self.catalog, slug).unwrap()
    }

    fn set(&self, slug: &str, date: &str) -> Review {
        self.clock.advance(1000);
        reviews::set_date(&self.store, &self.catalog, slug, date)
            .unwrap()
            .review
    }

    /// Solve it cleanly and wait for the day it comes back.
    fn solve_and_wait(&self, slug: &str) {
        let days = self.solve(slug).days.unwrap();
        self.clock.advance_days(days);
        assert_eq!(self.review(slug).standing, Standing::Due);
    }

    fn today(&self) -> Date {
        self.store.local_today().unwrap()
    }

    /// The slugs of the mastered problems, the last to be mastered first.
    fn mastered(&self) -> Vec<String> {
        reviews::queue(&self.store, &self.catalog)
            .unwrap()
            .mastered
            .into_iter()
            .map(|one| one.problem.slug)
            .collect()
    }

    fn queue(&self) -> (Vec<String>, Vec<String>) {
        let found = reviews::queue(&self.store, &self.catalog).unwrap();
        let slugs = |list: Vec<reviews::ProblemReview>| -> Vec<String> {
            list.into_iter().map(|one| one.problem.slug).collect()
        };
        (slugs(found.today), slugs(found.coming))
    }
}

fn struggles(review: &Review) -> Vec<Struggle> {
    review.last.as_ref().expect("a solve").struggles.clone()
}

#[test]
fn clean_solves_come_back_after_1_3_7_and_30_days_and_then_it_is_mastered() {
    let world = World::new();
    assert_eq!(world.review("easy").standing, Standing::Unsolved);
    for (step, gap) in STEPS.into_iter().enumerate() {
        let after = world.solve("easy");
        assert_eq!(
            (after.standing, after.days, after.step),
            (Standing::Coming, Some(i64::from(gap)), Some(step as u32))
        );
        assert_eq!(after.mastered_on, None);
        world.clock.advance_days(i64::from(gap) - 1);
        let eve = world.review("easy");
        assert_eq!((eve.standing, eve.days), (Standing::Coming, Some(1)));
        world.clock.advance_days(1);
        let due = world.review("easy");
        assert_eq!((due.standing, due.days), (Standing::Due, Some(0)));
    }
    world.clock.advance_days(2);
    assert_eq!(world.review("easy").days, Some(-2), "two days late");
    let done = world.solve("easy");
    assert_eq!(
        (done.standing, done.day, done.step, done.if_passed),
        (Standing::Finished, None, None, None)
    );
    let on = world.today();
    assert_eq!(done.mastered_on, Some(on));
    world.clock.advance_days(1000);
    let later = world.review("easy");
    assert_eq!(
        (later.standing, later.mastered_on),
        (Standing::Finished, Some(on))
    );
    assert_eq!(world.queue(), (vec![], vec![]));
    assert_eq!(world.mastered(), ["easy"]);
}

#[test]
fn what_a_pass_gives_is_the_next_step_and_at_the_last_one_mastered() {
    let world = World::new();
    assert_eq!(world.review("easy").if_passed, None, "not solved");
    for gives in [
        IfPassed::Days(3),
        IfPassed::Days(7),
        IfPassed::Days(30),
        IfPassed::Mastered,
    ] {
        let after = world.solve("easy");
        assert_eq!(after.if_passed, Some(gives), "{after:?}");
        world.clock.advance_days(after.days.unwrap());
    }
    assert_eq!(world.solve("easy").if_passed, None, "mastered");
}

#[test]
fn a_first_solve_is_day_1_whether_it_was_a_struggle_or_not() {
    for hint in [false, true] {
        let world = World::new();
        if hint {
            world.open("easy", Opened::Hint);
        }
        let after = world.solve("easy");
        assert_eq!(
            (after.standing, after.days, after.step, after.if_passed),
            (Standing::Coming, Some(1), Some(0), Some(IfPassed::Days(3))),
            "hint: {hint}"
        );
    }
}

#[test]
fn a_struggle_at_every_step_goes_back_to_day_1_and_then_3_7_and_30() {
    for clean in 0..=5 {
        let world = World::new();
        for _ in 0..clean {
            world.solve("easy");
            let days = world.review("easy").days.unwrap_or(300);
            world.clock.advance_days(days);
        }
        world.open("easy", Opened::Solution);
        let after = world.solve("easy");
        assert_eq!(
            (after.days, after.step, struggles(&after)),
            (Some(1), Some(0), vec![Struggle::Solution]),
            "after {clean} clean solves"
        );
        assert_eq!(after.mastered_on, None, "a struggle takes mastery away");
        for gap in [3, 7, 30] {
            world.clock.advance_days(world.review("easy").days.unwrap());
            assert_eq!(world.solve("easy").days, Some(gap));
        }
    }
}

#[test]
fn two_submits_that_failed_are_a_struggle_and_one_is_not() {
    for (failed, days, why) in [
        (vec!["wrong_answer"], 3, vec![]),
        (
            vec!["wrong_answer", "too_slow"],
            1,
            vec![Struggle::FailedSubmits],
        ),
        (
            vec!["wrong_answer", progress::INTERNAL_ERROR, "internal_error"],
            3,
            vec![],
        ),
    ] {
        // In a review: a clean one goes a step further, a struggle goes back to day 1.
        let world = World::new();
        world.solve_and_wait("easy");
        for verdict in &failed {
            world.submit("easy", verdict);
            world.clock.advance_days(1);
        }
        let after = world.solve("easy");
        assert_eq!(
            (after.days, struggles(&after)),
            (Some(days), why.clone()),
            "{failed:?}"
        );

        // In a first solve it is told, and the problem is back on day 1 all the same.
        let world = World::new();
        for verdict in &failed {
            world.submit("easy", verdict);
            // The first attempt goes back to the beginning, however many days ago.
            world.clock.advance_days(1);
        }
        let first = world.solve("easy");
        assert_eq!(
            (first.days, struggles(&first)),
            (Some(1), why),
            "{failed:?}"
        );
    }
}

#[test]
fn runs_that_failed_are_no_struggle() {
    let world = World::new();
    world.solve_and_wait("easy");
    for _ in 0..5 {
        world.record("easy", Mode::Run, "wrong_answer", None);
    }
    assert_eq!(world.solve("easy").days, Some(3));
}

#[test]
fn a_hint_or_the_solution_is_a_struggle_before_accepted_and_not_after() {
    for (what, why) in [
        (Opened::Hint, Struggle::Hint),
        (Opened::Solution, Struggle::Solution),
    ] {
        let world = World::new();
        world.solve_and_wait("easy");
        world.open("easy", what);
        world.open("easy", what);
        let after = world.solve("easy");
        assert_eq!((after.days, struggles(&after)), (Some(1), vec![why]));

        let world = World::new();
        world.solve("easy");
        world.open("easy", what);
        let after = world.review("easy");
        assert_eq!((after.days, struggles(&after)), (Some(1), vec![]));
        world.clock.advance_days(1);
        assert_eq!(
            world.solve("easy").days,
            Some(3),
            "what was opened after Accepted is no part of the next attempt"
        );
    }
}

#[test]
fn a_solve_over_the_time_of_its_difficulty_is_a_struggle_and_one_without_a_time_is_not() {
    for (slug, minutes) in [("easy", 15), ("medium", 30), ("hard", 45)] {
        let in_a_review = |seconds: Option<u64>| {
            let world = World::new();
            world.solve_and_wait(slug);
            match seconds {
                Some(seconds) => world.solve_in(slug, seconds),
                None => world.solve(slug),
            }
        };
        assert_eq!(in_a_review(Some(minutes * 60)).days, Some(3));
        let slow = in_a_review(Some(minutes * 60 + 1));
        assert_eq!(
            (slow.days, struggles(&slow)),
            (Some(1), vec![Struggle::Slow])
        );
        assert_eq!(in_a_review(None).days, Some(3), "no timer");
    }
}

#[test]
fn older_code_is_a_struggle_in_a_review_and_code_of_the_same_review_is_not() {
    let world = World::new();
    let first = world.submit("easy", "wrong_answer");
    world.open("easy", Opened::Submission(first));
    let first = world.solve("easy");
    assert_eq!(
        (first.days, struggles(&first)),
        (Some(1), vec![]),
        "in a first solve"
    );
    world.clock.advance_days(1);

    assert!(world.start("easy").started);
    let mine = world.submit("easy", "wrong_answer");
    world.open("easy", Opened::Submission(mine));
    assert_eq!(world.solve("easy").days, Some(3), "of this review");
    world.clock.advance_days(3);

    assert!(world.start("easy").started);
    world.open("easy", Opened::Submission(mine));
    let after = world.solve("easy");
    assert_eq!(
        (after.days, struggles(&after)),
        (Some(1), vec![Struggle::OlderCode])
    );
}

#[test]
fn code_kept_by_starting_a_review_is_older_than_it() {
    let world = World::new();
    world.solve_and_wait("easy");
    progress::save_draft(&world.store, "easy", "half an idea").unwrap();
    let kept = world.start("easy").kept.unwrap();
    world.open("easy", Opened::NotRun(kept));
    assert_eq!(struggles(&world.solve("easy")), [Struggle::OlderCode]);
}

#[test]
fn an_attempt_begins_where_the_review_was_started_or_the_day_after_the_solve_before() {
    // Not started: what failed and was opened since the day after the solve counts.
    let world = World::new();
    world.solve("easy");
    world.submit("easy", "wrong_answer");
    world.submit("easy", "wrong_answer");
    world.open("easy", Opened::Hint);
    world.clock.advance_days(1);
    assert_eq!(
        world.solve("easy").days,
        Some(3),
        "the same day as the solve"
    );
    world.clock.advance_days(1);
    world.submit("easy", "wrong_answer");
    world.submit("easy", "wrong_answer");
    world.clock.advance_days(2);
    assert_eq!(struggles(&world.solve("easy")), [Struggle::FailedSubmits]);

    // Started: only from then on.
    let world = World::new();
    world.solve("easy");
    world.clock.advance_days(3);
    world.submit("easy", "wrong_answer");
    world.submit("easy", "wrong_answer");
    world.open("easy", Opened::Solution);
    world.clock.advance_days(4);
    world.open("easy", Opened::Hint);
    world.submit("easy", "wrong_answer");
    assert!(world.start("easy").started);
    world.submit("easy", "wrong_answer");
    // The next day it is still the same review, and its one failure still counts.
    world.clock.advance_days(1);
    assert_eq!(world.review("easy").standing, Standing::Due);
    assert!(!world.start("easy").started);
    let after = world.solve("easy");
    assert_eq!((after.days, struggles(&after)), (Some(3), vec![]));

    let world = World::new();
    world.solve_and_wait("easy");
    world.open("easy", Opened::Hint);
    assert!(world.start("easy").started);
    world.open("easy", Opened::Hint);
    assert_eq!(
        struggles(&world.solve("easy")),
        [Struggle::Hint],
        "the same hint before the review does not hide the one in it"
    );
}

#[test]
fn only_the_first_solve_of_a_day_counts() {
    let world = World::new();
    let first = world.solve("easy");
    world.submit("easy", "wrong_answer");
    world.submit("easy", "wrong_answer");
    world.open("easy", Opened::Solution);
    assert_eq!(world.solve_in("easy", 100_000), first);

    // It can be a struggle, and then a clean one of the same day does not mend it.
    world.clock.advance_days(1);
    world.open("easy", Opened::Hint);
    let struggled = world.solve("easy");
    assert_eq!(struggled.days, Some(1));
    assert_eq!(world.solve("easy"), struggled);
}

#[test]
fn a_solve_before_its_date_moves_the_date_and_keeps_the_step() {
    let world = World::new();
    world.solve_and_wait("easy");
    assert_eq!(world.solve("easy").days, Some(3));
    world.clock.advance_days(1);
    let early = world.solve("easy");
    assert_eq!((early.days, early.step), (Some(3), Some(1)));
    world.clock.advance_days(2);
    world.open("easy", Opened::Hint);
    assert_eq!(
        world.solve("easy").days,
        Some(1),
        "a struggle like any other"
    );
}

#[test]
fn a_date_set_by_hand_wins_until_the_next_solve_and_does_not_change_the_step() {
    let world = World::new();
    world.solve("easy");
    let set = world.set("easy", "3d");
    assert_eq!((set.days, set.step, set.by_hand), (Some(3), Some(0), true));
    assert_eq!(world.set("easy", "10d").days, Some(10), "the last one wins");
    world.clock.advance_days(10);
    let after = world.solve("easy");
    assert_eq!(
        (after.days, after.step, after.by_hand),
        (Some(3), Some(1), false),
        "on its date, so it goes a step further, and the rule is back"
    );
    let set = world.set("easy", "2027-01-04");
    assert_eq!(set.day.unwrap().to_string(), "2027-01-04");
    assert_eq!(set.days, Some(15));
    let auto = world.set("easy", "auto");
    assert_eq!((auto.days, auto.by_hand), (Some(3), false));

    // A later choice does not rewrite what an earlier one did to the step.
    let world = World::new();
    world.solve("easy");
    world.set("easy", "1d");
    world.clock.advance_days(1);
    assert_eq!(world.solve("easy").days, Some(3));
    assert_eq!(world.set("easy", "5d").step, Some(1));
    assert_eq!(world.set("easy", "auto").days, Some(3));
}

#[test]
fn a_date_the_user_chose_may_be_further_than_30_days_away() {
    let world = World::new();
    world.solve("easy");
    assert_eq!(world.set("easy", "200d").days, Some(200));
    assert_eq!(world.review("easy").step, Some(0), "the step is the rule's");
}

#[test]
fn never_holds_through_a_solve_and_auto_goes_back_to_the_rule() {
    let world = World::new();
    world.solve("easy");
    let never = world.set("easy", "never");
    assert_eq!(
        (never.standing, never.day, never.by_hand),
        (Standing::Never, None, true)
    );
    world.clock.advance_days(7);
    assert_eq!(world.queue(), (vec![], vec![]));
    assert_eq!(world.solve("easy").standing, Standing::Never);
    let auto = world.set("easy", "auto");
    assert_eq!((auto.standing, auto.days), (Standing::Coming, Some(3)));
}

#[test]
fn a_mastered_problem_comes_back_by_hand_and_is_mastered_again_on_the_day_it_was() {
    let world = World::new();
    for _ in 0..5 {
        world.solve("easy");
        world
            .clock
            .advance_days(world.review("easy").days.unwrap_or(1));
    }
    let mastered_on = world.review("easy").mastered_on.expect("mastered");
    assert_eq!(world.review("easy").standing, Standing::Finished);
    assert_eq!(world.solve("easy").standing, Standing::Finished, "for fun");
    world.clock.advance_days(1);
    world.set("easy", "2d");
    world.clock.advance_days(2);
    assert_eq!(world.review("easy").standing, Standing::Due);
    assert!(world.start("easy").started);
    let again = world.solve("easy");
    assert_eq!(again.standing, Standing::Finished);
    assert_eq!(again.mastered_on, Some(mastered_on), "the first day it was");
    world.set("easy", "1d");
    world.clock.advance_days(1);
    world.open("easy", Opened::Hint);
    let back = world.solve("easy");
    assert_eq!(
        (back.days, back.mastered_on),
        (Some(1), None),
        "unless it was a struggle"
    );
}

/// Reviews are worked out from the history, so a store from 0.4 (steps of 3, 7, 21, 60 and 150
/// days) moves to day 1, 3, 7 and 30 with nothing to migrate.
#[test]
fn a_history_from_0_4_gets_dates_within_30_days_and_mastery_where_it_had_earned_it() {
    // Solves as 0.4 asked for them: on days 0, 7, 28, 88 and 238, each right on its date.
    let old_days = [0, 7, 21, 60, 150];
    let world = World::new();
    let mut day = 0;
    let mut seen = Vec::new();
    for (at, gap) in old_days.into_iter().enumerate() {
        world.clock.advance_days(gap);
        day += gap;
        let after = world.solve("easy");
        seen.push((day, after.step, after.days, after.mastered_on.is_some()));
        if let Some(days) = after.days {
            assert!(days <= 30, "solve {at}: {after:?}");
        }
    }
    assert_eq!(
        seen,
        [
            (0, Some(0), Some(1), false),
            (7, Some(1), Some(3), false),
            (28, Some(2), Some(7), false),
            (88, Some(3), Some(30), false),
            (238, None, None, true),
        ]
    );

    // A problem left late is due at once, never more than 30 days from its last solve, and it
    // keeps the step it earned: the user was not on time for the next.
    let world = World::new();
    world.solve("medium");
    world.clock.advance_days(7);
    let late = world.review("medium");
    assert_eq!(
        (late.standing, late.days, late.step),
        (Standing::Due, Some(-6), Some(0))
    );

    // A date the user chose is kept, even past 30 days.
    let world = World::new();
    world.solve("hard");
    assert_eq!(world.set("hard", "90d").days, Some(90));
    world.clock.advance_days(10);
    let kept = world.review("hard");
    assert_eq!(
        (kept.days, kept.by_hand, kept.step),
        (Some(80), true, Some(0))
    );
}

#[test]
fn the_mastered_come_last_mastered_first_and_are_in_neither_of_the_other_lists() {
    let world = World::new();
    let master = |slug: &str| {
        for _ in 0..5 {
            let days = world.solve(slug).days.unwrap_or(0);
            world.clock.advance_days(days.max(1));
        }
        assert_eq!(world.review(slug).standing, Standing::Finished, "{slug}");
    };
    master("medium");
    master("easy");
    world.solve("hard");
    assert_eq!(world.mastered(), ["easy", "medium"]);
    let (today, coming) = world.queue();
    assert_eq!((today, coming), (vec![], vec!["hard".to_owned()]));
    let one = world.review("easy");
    assert!(one.mastered_on > world.review("medium").mastered_on);
    assert_eq!((one.step, one.if_passed), (None, None));

    // A struggle takes a problem out of the mastered ones, and it is back on day 1.
    world.open("easy", Opened::Hint);
    world.solve("easy");
    assert_eq!(world.mastered(), ["medium"]);
}

#[test]
fn a_date_that_makes_no_sense_is_refused() {
    let world = World::new();
    let set = |slug: &str, date: &str| reviews::set_date(&world.store, &world.catalog, slug, date);
    assert!(matches!(
        set("easy", "3d"),
        Err(ReviewError::NotSolved(slug)) if slug == "easy"
    ));
    assert!(matches!(
        set("nowhere", "3d"),
        Err(ReviewError::UnknownProblem(_))
    ));
    world.solve("easy");
    for date in [
        "",
        "soon",
        "-3d",
        "3 d",
        "99999999999d",
        "3651d",
        "2026-12-09",
        "2026-02-30",
        "2099-01-01",
        // It was solved today.
        "0d",
        "2026-12-10",
    ] {
        assert!(
            matches!(set("easy", date), Err(ReviewError::InvalidDate(_))),
            "{date}"
        );
    }
    world.clock.advance_days(1);
    assert_eq!(world.set("easy", "0d").standing, Standing::Due);
}

#[test]
fn at_most_five_a_day_the_longest_overdue_first_less_those_done_today() {
    let difficulty = |at: usize| Difficulty::ALL[2 - at % 3];
    let specs: Vec<Spec> = (0..9)
        .map(|at| spec(&format!("p{at}"), &format!("{}", 9 - at), difficulty(at)))
        .collect();
    let world = World::with(&specs);
    // p8 is the longest overdue; the others are due on the same day.
    world.solve("p8");
    world.clock.advance_days(1);
    for at in 0..8 {
        world.solve(&format!("p{at}"));
    }
    assert_eq!(world.queue().0, ["p8"]);
    world.clock.advance_days(1);
    // Then Easy, Medium and Hard, each by title: p8 is "1", p0 is "9".
    let (today, coming) = world.queue();
    assert_eq!(today, ["p8", "p5", "p2", "p7", "p4"]);
    assert_eq!(coming, ["p1", "p6", "p3", "p0"]);

    world.solve("p8");
    let (today, coming) = world.queue();
    assert_eq!(today, ["p5", "p2", "p7", "p4"]);
    assert_eq!(coming, ["p1", "p6", "p3", "p0", "p8"]);
    // One of those that wait counts as well, and so does a struggle.
    world.open("p0", Opened::Hint);
    world.solve("p0");
    assert_eq!(world.queue().0, ["p5", "p2", "p7"]);
    for slug in ["p5", "p2", "p7"] {
        world.solve(slug);
    }
    assert_eq!(world.queue().0, [] as [&str; 0]);
    assert_eq!(world.queue().1[..4], ["p4", "p1", "p6", "p3"]);
    world.clock.advance_days(1);
    // The struggle of p0 brought it back on day 1: after the four that waited.
    assert_eq!(world.queue().0, ["p4", "p1", "p6", "p3", "p0"]);
}

#[test]
fn a_review_that_masters_a_problem_counts_among_the_five_done_today() {
    let specs: Vec<Spec> = (0..7)
        .map(|at| spec(&format!("p{at}"), &format!("{at}"), Difficulty::Easy))
        .collect();
    let world = World::with(&specs);
    // p0 to Day 30, on days 0, 1, 4 and 11: due on day 41.
    for _ in 0..3 {
        world.solve_and_wait("p0");
    }
    assert_eq!(world.solve("p0").step, Some(3));
    // The others first solved on day 40: due on day 41 too.
    world.clock.advance_days(29);
    for at in 1..7 {
        world.solve(&format!("p{at}"));
    }
    world.clock.advance_days(1);
    assert_eq!(world.queue().0, ["p0", "p1", "p2", "p3", "p4"]);
    assert_eq!(world.solve("p0").standing, Standing::Finished);
    for slug in ["p1", "p2", "p3", "p4"] {
        world.solve(slug);
    }
    let (today, coming) = world.queue();
    assert_eq!(
        today,
        [] as [&str; 0],
        "five reviews done today, the mastering one too"
    );
    assert_eq!(coming[..2], ["p5", "p6"]);
    assert_eq!(world.mastered(), ["p0"]);
}

#[test]
fn a_first_solve_and_one_before_its_date_are_no_review_done_today() {
    let specs: Vec<Spec> = (0..8)
        .map(|at| spec(&format!("p{at}"), "P", Difficulty::Easy))
        .collect();
    let world = World::with(&specs);
    for at in 0..7 {
        world.solve(&format!("p{at}"));
    }
    world.clock.advance_days(1);
    // On time: a review done, and it comes back on day 4.
    world.solve("p6");
    world.clock.advance_days(1);
    // Before its date, and a first solve: no review done.
    world.solve("p6");
    world.solve("p7");
    assert_eq!(world.queue().0.len(), A_DAY);
}

#[test]
fn a_problem_that_left_its_pack_is_in_no_queue() {
    let world = World::new();
    world.submit("gone", progress::ACCEPTED);
    world.solve("easy");
    assert_eq!(world.queue(), (vec![], vec!["easy".to_owned()]));
    assert!(matches!(
        reviews::of(&world.store, &world.catalog, "gone"),
        Err(ReviewError::UnknownProblem(_))
    ));
}

fn draft(world: &World, slug: &str) -> String {
    progress::load_draft(&world.store, &world.catalog, slug)
        .unwrap()
        .unwrap()
        .code
}

fn not_run(world: &World, slug: &str) -> Vec<String> {
    reviews::not_run(&world.store, Some(slug), None)
        .unwrap()
        .into_iter()
        .map(|one| one.code)
        .collect()
}

#[test]
fn starting_a_review_empties_the_draft_once_and_keeps_code_that_was_never_run() {
    let world = World::new();
    let starter = draft(&world, "easy");
    let typed = "class Solution:\n\t# ünrun 🐍  \r\n";
    progress::save_draft(&world.store, "easy", typed).unwrap();
    assert!(!world.start("easy").started, "not solved");
    world.solve("easy");
    let early = world.start("easy");
    assert!(!early.started, "not due");
    assert_eq!((early.kept, early.draft.code.as_str()), (None, typed));

    world.clock.advance_days(7);
    let started = world.start("easy");
    assert!(started.started);
    assert_eq!(started.draft.code, starter);
    assert!(started.review.review.started_at.is_some());
    assert_eq!(not_run(&world, "easy"), [typed]);
    assert!(started.kept.is_some());

    // New code, and the problem opened again: today, tomorrow, and with another date.
    progress::save_draft(&world.store, "easy", "new").unwrap();
    for _ in 0..3 {
        let again = world.start("easy");
        assert!(!again.started);
        assert_eq!(again.draft.code, "new");
        world.clock.advance_days(1);
    }
    world.set("easy", "2d");
    assert!(!world.start("easy").started);
    world.clock.advance_days(2);
    assert!(!world.start("easy").started, "still the same review");
    assert_eq!(draft(&world, "easy"), "new");

    world.solve_and_wait("easy");
    assert!(world.start("easy").started, "the next one starts");
    assert_eq!(not_run(&world, "easy"), ["new", typed], "newest first");
}

#[test]
fn only_code_that_would_be_lost_is_kept() {
    let world = World::new();
    let starter = draft(&world, "easy");
    world.solve("easy");
    for (code, kept) in [
        (starter.as_str(), vec![]),
        ("# easy accepted", vec![]),
        (" \n", vec![]),
        ("a", vec!["a"]),
        // Not twice in a row.
        ("a", vec!["a"]),
        ("b", vec!["b", "a"]),
        ("a", vec!["a", "b", "a"]),
    ] {
        world.clock.advance_days(200);
        world.set("easy", "0d");
        progress::save_draft(&world.store, "easy", code).unwrap();
        assert!(world.start("easy").started, "{code:?}");
        assert_eq!(not_run(&world, "easy"), kept, "{code:?}");
        assert_eq!(draft(&world, "easy"), starter);
        world.solve("easy");
    }
    world
        .store
        .save_draft("easy", "python", "run before")
        .unwrap();
    let run = NewSubmission {
        code: "run before".into(),
        mode: Mode::Run,
        verdict: "wrong_answer".into(),
        ..accepted("easy")
    };
    progress::record_submission(&world.store, &run, &[]).unwrap();
    reviews::replace_draft(&world.store, &world.catalog, "easy", "x").unwrap();
    assert_eq!(not_run(&world, "easy"), ["a", "b", "a"], "a Run has it");
}

fn accepted(slug: &str) -> NewSubmission {
    NewSubmission {
        slug: slug.into(),
        language: progress::LANGUAGE.into(),
        mode: Mode::Submit,
        code: "pass".into(),
        verdict: progress::ACCEPTED.into(),
        passed: 1,
        total: 1,
        runtime_ns: None,
        memory_kb: None,
        ref_ratio: None,
        error: None,
        elapsed_seconds: None,
    }
}

#[test]
fn a_draft_is_replaced_and_kept_only_if_it_was_never_run() {
    let world = World::new();
    let replace =
        |code: &str| reviews::replace_draft(&world.store, &world.catalog, "easy", code).unwrap();
    assert_eq!(replace("one"), None, "there was no draft");
    assert_eq!(replace("one"), None, "nothing is replaced");
    let kept = replace("two").expect("`one` is kept");
    let found = world.store.not_run(kept).unwrap().unwrap();
    assert_eq!((found.slug.as_str(), found.code.as_str()), ("easy", "one"));
    assert_eq!(found.created_at, world.clock.now_ms());
    assert_eq!(draft(&world, "easy"), "two");
    assert_eq!(not_run(&world, "medium"), [] as [&str; 0]);
    assert_eq!(
        reviews::not_run(&world.store, None, Some(5)).unwrap().len(),
        1
    );
    // It counts in nothing.
    assert_eq!(
        progress::of(&world.store, "easy").unwrap(),
        morecode_core::store::Progress::new("easy")
    );
    assert!(
        progress::history(&world.store, None, None)
            .unwrap()
            .is_empty()
    );
}

#[test]
fn of_two_clients_that_start_a_review_at_once_one_does_and_one_copy_is_kept() {
    for round in 0..8 {
        let world = World::new();
        world.solve_and_wait("easy");
        progress::save_draft(&world.store, "easy", "typed").unwrap();
        let together = Barrier::new(4);
        let started: Vec<Started> = thread::scope(|scope| {
            let clients: Vec<_> = (0..4)
                .map(|_| {
                    scope.spawn(|| {
                        let store = open(world.tmp.path(), &world.clock);
                        let catalog = catalog(&store);
                        together.wait();
                        reviews::start(&store, &catalog, "easy").unwrap()
                    })
                })
                .collect();
            clients.into_iter().map(|it| it.join().unwrap()).collect()
        });
        assert_eq!(
            started.iter().filter(|it| it.started).count(),
            1,
            "round {round}"
        );
        assert!(started.iter().all(|it| it.draft.saved_at.is_none()));
        assert_eq!(not_run(&world, "easy"), ["typed"]);
    }
}

#[test]
fn only_what_exists_and_belongs_to_the_problem_can_be_opened() {
    let world = World::new();
    let other = world.submit("medium", "wrong_answer");
    for opened in [Opened::Submission(other), Opened::Submission(99)] {
        assert!(matches!(
            reviews::note_opened(&world.store, "easy", opened),
            Err(ReviewError::UnknownSubmission { .. })
        ));
    }
    assert!(matches!(
        reviews::note_opened(&world.store, "easy", Opened::NotRun(1)),
        Err(ReviewError::UnknownNotRun { .. })
    ));
}

#[test]
fn opening_the_same_thing_again_in_an_attempt_is_written_once_a_day() {
    let world = World::new();
    let events = || world.store.review_history("easy").unwrap().events.len();
    for _ in 0..3 {
        world.open("easy", Opened::Hint);
    }
    assert_eq!(events(), 1);
    world.open("easy", Opened::Solution);
    assert_eq!(events(), 2);
    world.solve("easy");
    world.open("easy", Opened::Hint);
    world.open("easy", Opened::Hint);
    assert_eq!(events(), 3);
    // The day after the solve the next attempt begins, so this one is needed.
    world.clock.advance_days(1);
    world.open("easy", Opened::Hint);
    assert_eq!(events(), 4);
    world.clock.advance_days(6);
    assert_eq!(struggles(&world.solve("easy")), [Struggle::Hint]);
}

/// Runs the test `name` again in a process of its own whose time zone is `zone`, a POSIX rule that
/// needs no time zone database. True in that process.
fn in_zone(name: &str, zone: &str) -> bool {
    const INSIDE: &str = "MORECODE_TEST_ZONE";
    if let Ok(inside) = std::env::var(INSIDE) {
        return inside == zone;
    }
    let output = Command::new(std::env::current_exe().unwrap())
        .args([name, "--exact", "--nocapture"])
        .env("TZ", zone)
        .env(INSIDE, zone)
        .output()
        .unwrap();
    let said = String::from_utf8_lossy(&output.stdout).into_owned();
    assert!(
        output.status.success() && said.contains("1 passed"),
        "in {zone}: {said}{}",
        String::from_utf8_lossy(&output.stderr)
    );
    false
}

/// Central Europe: UTC+1, and UTC+2 from the last Sunday of March to that of October.
const PARIS: &str = "CET-1CEST,M3.5.0,M10.5.0/3";
/// Pacific time: UTC-8, and UTC-7 from the second Sunday of March to the first of November.
const LOS_ANGELES: &str = "PST8PDT,M3.2.0,M11.1.0";

fn utc(year: i32, month: u8, day: u8, hour: i64, minute: i64) -> i64 {
    Date::new(year, month, day).unwrap().unix_ms() + hour * HOUR + minute * 60_000
}

#[test]
fn days_are_those_of_the_user_on_each_side_of_utc() {
    const NAME: &str = "days_are_those_of_the_user_on_each_side_of_utc";
    // 23:30 on 10 December there, and 00:30 the day after.
    for (zone, late) in [
        (PARIS, utc(2026, 12, 10, 22, 30)),
        (LOS_ANGELES, utc(2026, 12, 11, 7, 30)),
    ] {
        if !in_zone(NAME, zone) {
            continue;
        }
        let world = World::new();
        world.clock.set(late);
        assert_eq!(world.store.local_today().unwrap().to_string(), "2026-12-10");
        let solved = world.solve("easy");
        assert_eq!(solved.day.unwrap().to_string(), "2026-12-11");
        // An hour later it is tomorrow there, whatever it is in UTC, so it is due.
        world.clock.set(late + HOUR);
        let due = world.review("easy");
        assert_eq!((due.standing, due.days), (Standing::Due, Some(0)));
        let again = world.solve("easy");
        assert_eq!(
            again.day.unwrap().to_string(),
            "2026-12-14",
            "another day, so it counts"
        );
        // It is due from local midnight on.
        world.clock.set(late + 3 * DAY + 29 * 60_000);
        assert_eq!(world.review("easy").standing, Standing::Coming);
        world.clock.set(late + 3 * DAY + 30 * 60_000);
        assert_eq!(world.review("easy").standing, Standing::Due);
    }
}

#[test]
fn a_past_moment_falls_on_the_day_it_was_there_then_over_summer_time() {
    const NAME: &str = "a_past_moment_falls_on_the_day_it_was_there_then_over_summer_time";
    // The last winter evening and the first summer one, at 23:30 there, and the other way round.
    for (zone, evenings) in [
        (
            PARIS,
            [
                ("2026-03-28", utc(2026, 3, 28, 22, 30)),
                ("2026-03-29", utc(2026, 3, 29, 21, 30)),
                ("2026-10-24", utc(2026, 10, 24, 21, 30)),
                ("2026-10-25", utc(2026, 10, 25, 22, 30)),
            ],
        ),
        (
            LOS_ANGELES,
            [
                ("2026-03-07", utc(2026, 3, 8, 7, 30)),
                ("2026-03-08", utc(2026, 3, 9, 6, 30)),
                ("2026-10-31", utc(2026, 11, 1, 6, 30)),
                ("2026-11-01", utc(2026, 11, 2, 7, 30)),
            ],
        ),
    ] {
        if !in_zone(NAME, zone) {
            continue;
        }
        for (day, at) in evenings {
            let world = World::new();
            for (moment, expected) in [(at, 0), (at + HOUR, 1)] {
                let there = world.store.local_date(moment).unwrap();
                let first = Date::parse(day).unwrap();
                assert_eq!(there.days_since(first), expected, "{day}");
            }
            world.clock.set(at - 1000);
            let due = world.solve("easy").day.unwrap();
            assert_eq!(due, Date::parse(day).unwrap().plus_days(1));
            // Read half a year later, in the other season, it is still that day.
            world.clock.advance_days(180);
            assert_eq!(world.review("easy").day, Some(due));
        }
    }
}

/// What happens in a generated history. Time goes on by at least a minute each time.
#[derive(Debug, Clone)]
enum Happens {
    Submit(&'static str, Option<u64>),
    Start,
    Open(Happened),
    /// An earlier submission, counted back from the last.
    OpenCode(usize),
    Choose(u8, i64),
}

fn happens() -> impl Strategy<Value = Happens> {
    prop_oneof![
        4 => prop::option::of(0u64..4000).prop_map(|time| Happens::Submit("accepted", time)),
        3 => Just(Happens::Submit("wrong_answer", None)),
        1 => Just(Happens::Submit("internal_error", None)),
        2 => Just(Happens::Start),
        1 => Just(Happens::Open(Happened::Hint)),
        1 => Just(Happens::Open(Happened::Solution)),
        1 => (0usize..4).prop_map(Happens::OpenCode),
        2 => (0u8..5, 0i64..30).prop_map(|(kind, days)| Happens::Choose(kind, days)),
    ]
}

fn moment(at: i64) -> Moment {
    Moment {
        at,
        day: Date::from_unix_ms(at),
    }
}

/// Between two things: minutes, hours or days.
fn pause() -> impl Strategy<Value = i64> {
    prop_oneof![
        1i64..60,
        60i64..1440,
        1440i64..14_400,
        Just(30_240),
        Just(86_400)
    ]
    .prop_map(|minutes| minutes * 60_000)
}

fn histories() -> impl Strategy<Value = (ReviewHistory, i64)> {
    prop::collection::vec((happens(), pause()), 0..40).prop_map(|all| {
        let mut history = ReviewHistory::default();
        let mut at = START;
        for (what, pause) in all {
            at += pause;
            let when = moment(at);
            match what {
                Happens::Submit(verdict, seconds) => history.submits.push(Submitted {
                    when,
                    verdict: verdict.into(),
                    seconds,
                }),
                Happens::Start => history.events.push(AttemptEvent {
                    when,
                    what: Happened::ReviewStarted,
                    made: None,
                }),
                Happens::Open(what) => history.events.push(AttemptEvent {
                    when,
                    what,
                    made: None,
                }),
                Happens::OpenCode(back) => {
                    let made = history.submits.iter().rev().nth(back).map(|it| it.when);
                    if made.is_some() {
                        history.events.push(AttemptEvent {
                            when,
                            what: Happened::Submission,
                            made,
                        });
                    }
                }
                Happens::Choose(kind, days) => history.dates.push(DateSet {
                    when,
                    choice: match kind {
                        0 => DateChoice::Never,
                        1 => DateChoice::Auto,
                        _ => DateChoice::Day(when.day.plus_days(days)),
                    },
                }),
            }
        }
        (history, at)
    })
}

/// The rule as the issue writes it, solve by solve, each looking back over the whole history.
/// `(last solve, step, clean)`, `step` counting from 0 and 4 being mastered.
fn by_the_book(history: &ReviewHistory, minutes: u64) -> Vec<(Moment, usize, bool)> {
    let mut solves: Vec<(Moment, usize, bool)> = Vec::new();
    for accepted in history.submits.iter().filter(|it| it.verdict == "accepted") {
        let now = accepted.when;
        let before = solves.last().copied();
        if before.is_some_and(|(last, ..)| last.day == now.day) {
            continue;
        }
        let since = before.map_or(i64::MIN, |(last, ..)| last.at);
        let started = history
            .events
            .iter()
            .find(|it| {
                it.what == Happened::ReviewStarted && since < it.when.at && it.when.at < now.at
            })
            .filter(|_| before.is_some())
            .map(|it| it.when.at);
        let within = |when: Moment| {
            when.at < now.at
                && match (started, before) {
                    (Some(at), _) => when.at >= at,
                    (None, Some((last, ..))) => when.day > last.day,
                    (None, None) => true,
                }
        };
        let failed = history
            .submits
            .iter()
            .filter(|it| within(it.when) && it.verdict == "wrong_answer")
            .count();
        let opened = history.events.iter().any(|it| {
            within(it.when)
                && match it.what {
                    Happened::ReviewStarted => false,
                    Happened::Hint | Happened::Solution => true,
                    Happened::Submission => before.is_some() && !within(it.made.unwrap()),
                }
        });
        let slow = accepted.seconds.is_some_and(|it| it > minutes * 60);
        let clean = failed < 2 && !opened && !slow;
        let chosen = history
            .dates
            .iter()
            .rev()
            .find(|it| since < it.when.at && it.when.at < now.at)
            .map(|it| it.choice);
        let step = match before {
            _ if !clean => 0,
            None => 0,
            Some((last, step, _)) => {
                let due = match chosen {
                    Some(DateChoice::Day(day)) => Some(day),
                    _ => STEPS
                        .get(step)
                        .map(|days| last.day.plus_days(i64::from(*days))),
                };
                let on_time = due.is_some_and(|day| day <= now.day);
                if on_time { (step + 1).min(4) } else { step }
            }
        };
        solves.push((now, step, clean));
    }
    solves
}

proptest! {
    #[test]
    fn the_state_is_what_the_rules_say_and_depends_only_on_the_history_and_today(
        (history, end) in histories(),
        later in 0i64..400,
        difficulty in prop::sample::select(Difficulty::ALL),
    ) {
        let minutes = morecode_core::reviews::rule::minutes(difficulty);
        let solves = by_the_book(&history, minutes);
        let today = moment(end).day.plus_days(later);
        let now = review(&history, difficulty, today);
        match solves.last() {
            None => prop_assert_eq!(now.standing, Standing::Unsolved),
            Some((last, step, clean)) => {
                let found = now.last.as_ref().unwrap();
                prop_assert_eq!(found.when, *last);
                prop_assert_eq!(found.struggles.is_empty(), *clean);
                prop_assert_eq!(now.step, (*step < STEPS.len()).then_some(*step as u32));
                // What a pass gives: the next step's days, or mastered; nothing once mastered.
                prop_assert_eq!(
                    now.if_passed,
                    now.step.map(|step| STEPS
                        .get(step as usize + 1)
                        .map_or(IfPassed::Mastered, |days| IfPassed::Days(*days)))
                );
                // Mastered since the first solve of the run at the last step.
                let back = solves.iter().rev().take_while(|(_, it, _)| *it == STEPS.len());
                let since = back.last().map(|(solve, ..)| solve.day);
                prop_assert_eq!(now.mastered_on, since);
                prop_assert_eq!(now.mastered_on.is_some(), now.step.is_none());
                if !now.by_hand {
                    let day = STEPS.get(*step).map(|days| last.day.plus_days(i64::from(*days)));
                    prop_assert_eq!(now.day, day);
                    // Never further than 30 days from the last solve, unless the user chose.
                    prop_assert!(now.day.is_none_or(|day| day.days_since(last.day) <= 30));
                }
            }
        }
        // Nothing but the history and today: not the order it is read in, nor when it is asked.
        let mut shuffled = history.clone();
        shuffled.submits.reverse();
        shuffled.events.reverse();
        shuffled.dates.reverse();
        prop_assert_eq!(&review(&shuffled, difficulty, today), &now);
        let tomorrow = review(&history, difficulty, today.plus_days(1));
        prop_assert_eq!(tomorrow.day, now.day);
        prop_assert_eq!(tomorrow.days, now.days.map(|days| days - 1));
        prop_assert_eq!(&tomorrow.last, &now.last);
    }

    #[test]
    fn a_clean_solve_never_brings_it_back_sooner_than_the_one_before(
        (history, end) in histories(),
        later in 1i64..400,
    ) {
        // A review in good order: started, and solved at once.
        let day = moment(end).day.plus_days(later);
        let before = review(&history, Difficulty::Easy, day);
        prop_assume!(before.last.is_some());
        let mut solved = history.clone();
        // Noon of that day.
        let at = day.unix_ms() + 12 * HOUR;
        solved.events.push(AttemptEvent {
            when: moment(at),
            what: Happened::ReviewStarted,
            made: None,
        });
        solved.submits.push(Submitted {
            when: moment(at + 1),
            verdict: "accepted".into(),
            seconds: None,
        });
        let after = review(&solved, Difficulty::Easy, day);
        // A review that was going on may already hold a struggle.
        prop_assume!(after.last.as_ref().unwrap().struggles.is_empty());
        let never = u32::MAX;
        prop_assert!(after.step.unwrap_or(never) >= before.step.unwrap_or(never));
        prop_assert_ne!(after.standing, Standing::Due, "a solved problem is not due that day");
    }

    #[test]
    fn a_problem_is_in_the_queue_at_most_once_and_at_most_five_are_for_today(
        all in prop::collection::vec((histories(), prop::sample::select(Difficulty::ALL)), 0..20),
        later in 0i64..60,
    ) {
        let end = all.iter().map(|((_, end), _)| *end).max().unwrap_or(START);
        let today = moment(end).day.plus_days(later);
        let reviews: Vec<_> = all
            .iter()
            .enumerate()
            .map(|(id, ((history, _), difficulty))| {
                ((id, *difficulty), review(history, *difficulty, today))
            })
            .collect();
        let dated = reviews.iter().filter(|(_, it)| it.day.is_some()).count();
        let due = reviews.iter().filter(|(_, it)| it.standing == Standing::Due).count();
        let (now, coming) = queue(reviews, today, |(id, difficulty)| {
            (*difficulty, format!("{id:02}"))
        });
        prop_assert!(now.len() <= A_DAY.min(due));
        prop_assert!(now.iter().all(|(_, it)| it.standing == Standing::Due));
        let listed: Vec<_> = now.iter().chain(&coming).collect();
        prop_assert_eq!(listed.len(), dated);
        let mut ids: Vec<_> = listed.iter().map(|((id, _), _)| id).collect();
        ids.sort();
        ids.dedup();
        prop_assert_eq!(ids.len(), dated);
        prop_assert!(listed.is_sorted_by_key(|(_, it)| it.days));
    }
}

#[test]
fn hidden_topics_hide_again_from_the_day_a_problem_comes_back_until_it_is_solved() {
    let world = World::new();
    world.store.set_setting(BLIND_SETTING, "true").unwrap();
    let hidden = |slug: &str| {
        let listed = world
            .catalog
            .search(&world.store, &SearchQuery::default())
            .unwrap()
            .into_iter()
            .find(|problem| problem.slug == slug)
            .unwrap();
        let detail = world.catalog.get(&world.store, slug).unwrap().unwrap();
        assert_eq!(detail.summary.topics_hidden, listed.topics_hidden, "{slug}");
        listed.topics_hidden
    };
    assert!(hidden("easy"), "not solved");
    world.solve("easy");
    assert!(!hidden("easy"), "solved");
    world.clock.advance_days(1);
    assert_eq!(world.review("easy").standing, Standing::Due);
    assert!(hidden("easy"), "its day has come");
    world.clock.advance_days(30);
    assert!(hidden("easy"), "late");
    world.solve("easy");
    assert!(!hidden("easy"), "solved again");
    assert!(hidden("medium"), "the others as they were");

    world.store.set_setting(BLIND_SETTING, "false").unwrap();
    world.clock.advance_days(60);
    assert_eq!(world.review("easy").standing, Standing::Due);
    assert!(!hidden("easy"), "only while the user hides topics");
}
