//! What was done on each day and the streak, over a store and a clock that the tests move.

use std::process::Command;
use std::sync::Arc;

use morecode_core::activity::{self, ActivityError, Counts, MAX_WEEKS};
use morecode_core::progress;
use morecode_core::store::{DataDir, Date, ManualClock, Mode, NewSubmission, Store};
use tempfile::TempDir;

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;
/// Thursday 10 December 2026, at noon UTC: the same day almost everywhere.
const START: i64 = 1_796_860_800_000 + 12 * HOUR;

struct World {
    _tmp: TempDir,
    clock: Arc<ManualClock>,
    store: Store,
}

impl World {
    fn at(now: i64) -> Self {
        let tmp = TempDir::new().unwrap();
        let clock = Arc::new(ManualClock::new(now));
        let store = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone()).unwrap();
        Self {
            _tmp: tmp,
            clock,
            store,
        }
    }

    fn new() -> Self {
        Self::at(START)
    }

    fn submit(&self, slug: &str, verdict: &str) {
        self.clock.advance(1000);
        let new = NewSubmission {
            slug: slug.into(),
            language: progress::LANGUAGE.into(),
            mode: Mode::Submit,
            code: format!("# {slug} {verdict}"),
            verdict: verdict.into(),
            passed: 1,
            total: 1,
            runtime_ns: None,
            memory_kb: None,
            ref_ratio: None,
            error: None,
            elapsed_seconds: None,
        };
        progress::record_submission(&self.store, &new, &[]).unwrap();
    }

    fn solve(&self, slug: &str) {
        self.submit(slug, progress::ACCEPTED);
    }

    fn read(&self, slug: &str) {
        self.clock.advance(1000);
        self.store.mark_lesson_read(slug).unwrap();
    }

    /// Answers `cards`, each in a session of its own of them all, as a session asks again later.
    fn answer(&self, cards: &[(&str, bool)]) {
        let ids: Vec<String> = cards.iter().map(|&(card, _)| card.to_owned()).collect();
        let session = self
            .store
            .start_card_session("system-design", Some("caching"), None, true, &ids)
            .unwrap();
        for &(card, right) in cards {
            self.clock.advance(1000);
            self.store
                .answer_card(session.id, card, right, |_, _| true)
                .unwrap()
                .unwrap();
        }
    }

    fn quiz(&self, slug: &str) {
        self.clock.advance(1000);
        self.store.record_quiz_attempt(slug, &[0], 0, 1).unwrap();
    }

    fn counts(&self) -> Vec<Counts> {
        activity::activity(&self.store, 2)
            .unwrap()
            .days
            .iter()
            .map(|day| day.counts)
            .collect()
    }

    fn today(&self) -> Counts {
        *self.counts().last().unwrap()
    }
}

fn counts(solved: usize, reviewed: usize, read: usize) -> Counts {
    Counts {
        solved,
        reviewed,
        read,
        ..Counts::default()
    }
}

#[test]
fn nothing_done_is_all_zeros_with_no_streak() {
    let world = World::new();
    let found = activity::activity(&world.store, 16).unwrap();
    assert_eq!(found.days.len(), 112);
    assert!(found.days.iter().all(|day| day.counts == Counts::default()));
    assert_eq!(
        found.days.last().unwrap().date,
        world.store.local_today().unwrap()
    );
    assert_eq!(
        (
            found.streak.current,
            found.streak.longest,
            found.streak.today_done
        ),
        (0, 0, false)
    );
}

#[test]
fn the_weeks_are_one_to_fifty_three() {
    let world = World::new();
    for weeks in [0, MAX_WEEKS + 1, 1000] {
        assert!(matches!(
            activity::activity(&world.store, weeks),
            Err(ActivityError::Weeks(found)) if found == weeks
        ));
    }
    assert_eq!(
        activity::activity(&world.store, MAX_WEEKS)
            .unwrap()
            .days
            .len(),
        7 * MAX_WEEKS as usize
    );
}

#[test]
fn a_solve_a_review_and_a_lesson_read_count_one_each_on_the_same_day() {
    let world = World::new();
    world.solve("alpha");
    assert_eq!(world.today(), counts(1, 0, 0));
    // A first solve comes back the next day.
    world.clock.advance(DAY);
    world.solve("alpha");
    world.solve("beta");
    world.read("two-pointers");
    assert_eq!(world.today(), counts(1, 1, 1));
    let before = world.counts();
    assert_eq!(before[before.len() - 2], counts(1, 0, 0));
}

#[test]
fn a_second_accepted_submit_that_was_not_due_counts_nothing() {
    let world = World::new();
    world.solve("alpha");
    // The same day: only the first one of a day counts.
    world.solve("alpha");
    assert_eq!(world.today(), counts(1, 0, 0));
    // The next day it is due: a review done.
    world.clock.advance(DAY);
    world.solve("alpha");
    assert_eq!(world.today(), counts(0, 1, 0));
    // The day after, long before it is due again (in 3 days).
    world.clock.advance(DAY);
    world.solve("alpha");
    assert_eq!(world.today(), Counts::default());
    // A Submit that was not accepted counts nothing either, even of a problem not solved yet.
    world.submit("beta", "wrong_answer");
    assert_eq!(world.today(), Counts::default());
}

#[test]
fn a_lesson_counts_on_the_day_it_was_marked_and_not_after_it_is_unmarked() {
    let world = World::new();
    world.read("a");
    world.read("b");
    // Marking a lesson that is marked changes nothing.
    world.read("a");
    assert_eq!(world.today(), counts(0, 0, 2));
    world.clock.advance(DAY);
    world.store.unmark_lesson_read("a").unwrap();
    let days = world.counts();
    assert_eq!(days[days.len() - 2], counts(0, 0, 1));
}

#[test]
fn a_card_and_a_quiz_count_once_a_day_each_and_keep_the_streak() {
    let world = World::new();
    world.solve("alpha");
    world.clock.advance(DAY);
    // Wrong, then right: the same card. Another session the same day adds only the new one.
    world.answer(&[("ttl", false), ("lru", true), ("ttl", true)]);
    world.answer(&[("lru", true), ("cdn", false)]);
    world.quiz("choosing-a-cache");
    world.quiz("choosing-a-cache");
    let found = Counts {
        cards: 3,
        quizzes: 1,
        ..Counts::default()
    };
    assert_eq!(world.today(), found);
    // A day of one card alone, the same as the day before: it counts again, and the run goes on.
    world.clock.advance(DAY);
    world.answer(&[("ttl", false)]);
    assert_eq!(world.today().cards, 1);
    let streak = activity::activity(&world.store, 1).unwrap().streak;
    assert_eq!(
        (streak.current, streak.longest, streak.today_done),
        (3, 3, true)
    );
    // And so does a day of one quiz.
    world.clock.advance(DAY);
    world.quiz("choosing-a-cache");
    let streak = activity::activity(&world.store, 1).unwrap().streak;
    assert_eq!((streak.current, streak.today_done), (4, true));
}

#[test]
fn the_streak_lasts_until_midnight_and_a_quiet_day_breaks_it() {
    let world = World::new();
    world.solve("a");
    world.clock.advance(DAY);
    world.read("x");
    world.clock.advance(DAY);
    world.solve("b");
    let streak = activity::activity(&world.store, 1).unwrap().streak;
    assert_eq!(
        (streak.current, streak.longest, streak.today_done),
        (3, 3, true)
    );
    // A day with nothing: the run still counts, for it reached yesterday.
    world.clock.advance(DAY);
    let streak = activity::activity(&world.store, 1).unwrap().streak;
    assert_eq!(
        (streak.current, streak.longest, streak.today_done),
        (3, 3, false)
    );
    // Another one: it is broken, and the longest remembers it.
    world.clock.advance(DAY);
    let streak = activity::activity(&world.store, 1).unwrap().streak;
    assert_eq!(
        (streak.current, streak.longest, streak.today_done),
        (0, 3, false)
    );
    world.read("y");
    let streak = activity::activity(&world.store, 1).unwrap().streak;
    assert_eq!(
        (streak.current, streak.longest, streak.today_done),
        (1, 3, true)
    );
}

#[test]
fn the_longest_streak_counts_days_before_the_weeks_asked_for() {
    let world = World::new();
    for at in 0..10 {
        world.read(&format!("lesson-{at}"));
        world.clock.advance(DAY);
    }
    world.clock.advance_days(30);
    let found = activity::activity(&world.store, 1).unwrap();
    assert!(found.days.iter().all(|day| day.counts == Counts::default()));
    assert_eq!((found.streak.current, found.streak.longest), (0, 10));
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

/// On the day the clocks change, in a day of 23 or 25 hours, both ends of the day are its own, and
/// the days either side of it follow one another with none missing or twice.
fn across_a_change(zone: &str, events: [(&str, i64); 4], local: [(u8, u8); 4]) {
    let world = World::at(events[0].1);
    for (slug, at) in events {
        world.clock.set(at);
        world.solve(slug);
    }
    world.clock.set(events[3].1 + 1000);
    let today = world.store.local_today().unwrap();
    assert_eq!((today.month(), today.day()), local[3], "{zone}");
    let found = activity::activity(&world.store, 1).unwrap();
    let done: Vec<((u8, u8), usize)> = found
        .days
        .iter()
        .filter(|day| day.counts.amount() > 0)
        .map(|day| ((day.date.month(), day.date.day()), day.counts.solved))
        .collect();
    let mut expected: Vec<((u8, u8), usize)> = Vec::new();
    for day in local {
        match expected.last_mut() {
            Some(last) if last.0 == day => last.1 += 1,
            _ => expected.push((day, 1)),
        }
    }
    assert_eq!(done, expected, "{zone}");
    // However many hours the days between had, they follow one another.
    let streak = found.streak;
    assert_eq!(streak.current as usize, expected.len(), "{zone}");
    assert_eq!(streak.longest, streak.current, "{zone}");
}

#[test]
fn days_follow_the_local_clock_across_the_change_to_summer_time() {
    const NAME: &str = "days_follow_the_local_clock_across_the_change_to_summer_time";
    // Paris springs forward at 01:00 UTC on 29 March 2026: that day has 23 hours.
    if in_zone(NAME, PARIS) {
        across_a_change(
            PARIS,
            [
                ("a", utc(2026, 3, 28, 23, 30)), // 00:30 on the 29th
                ("b", utc(2026, 3, 29, 21, 30)), // 23:30 on the 29th
                ("c", utc(2026, 3, 29, 22, 30)), // 00:30 on the 30th
                ("d", utc(2026, 3, 30, 12, 0)),
            ],
            [(3, 29), (3, 29), (3, 30), (3, 30)],
        );
    }
    // Los Angeles springs forward at 10:00 UTC on 8 March 2026.
    if in_zone(NAME, LOS_ANGELES) {
        across_a_change(
            LOS_ANGELES,
            [
                ("a", utc(2026, 3, 8, 8, 30)),  // 00:30 on the 8th
                ("b", utc(2026, 3, 9, 6, 30)),  // 23:30 on the 8th
                ("c", utc(2026, 3, 9, 7, 30)),  // 00:30 on the 9th
                ("d", utc(2026, 3, 10, 12, 0)), // the 10th
            ],
            [(3, 8), (3, 8), (3, 9), (3, 10)],
        );
    }
}

#[test]
fn days_follow_the_local_clock_across_the_change_from_summer_time() {
    const NAME: &str = "days_follow_the_local_clock_across_the_change_from_summer_time";
    // Paris goes back at 01:00 UTC on 25 October 2026: that day has 25 hours.
    if in_zone(NAME, PARIS) {
        across_a_change(
            PARIS,
            [
                ("a", utc(2026, 10, 24, 22, 30)), // 00:30 on the 25th
                ("b", utc(2026, 10, 25, 22, 30)), // 23:30 on the 25th
                ("c", utc(2026, 10, 25, 23, 30)), // 00:30 on the 26th
                ("d", utc(2026, 10, 26, 12, 0)),
            ],
            [(10, 25), (10, 25), (10, 26), (10, 26)],
        );
    }
    // Los Angeles goes back at 09:00 UTC on 1 November 2026.
    if in_zone(NAME, LOS_ANGELES) {
        across_a_change(
            LOS_ANGELES,
            [
                ("a", utc(2026, 11, 1, 7, 30)), // 00:30 on the 1st
                ("b", utc(2026, 11, 2, 7, 30)), // 23:30 on the 1st
                ("c", utc(2026, 11, 2, 8, 30)), // 00:30 on the 2nd
                ("d", utc(2026, 11, 3, 12, 0)), // the 3rd
            ],
            [(11, 1), (11, 1), (11, 2), (11, 3)],
        );
    }
}
