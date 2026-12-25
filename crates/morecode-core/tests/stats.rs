//! The stats acceptance tests: the hand-written history, the ordering, the empty history, the
//! calendar weeks and the time zones.

mod catalog_common;

use std::fs;
use std::path::Path;
use std::process::Command;
use std::sync::Arc;

use catalog_common::{Spec, write_pack};
use morecode_core::catalog::{Catalog, PackDirs, Subject};
use morecode_core::progress::{self, Stats, count_stats};
use morecode_core::store::{
    DataDir, Date, Difficulty, ManualClock, Mode, NewSubmission, StatsProblem, StatsSubmission,
    Store,
};
use tempfile::TempDir;

fn open(root: &Path, clock: &Arc<ManualClock>) -> Store {
    Store::open_with_clock(DataDir::new(root), clock.clone()).unwrap()
}

fn user_catalog(store: &Store) -> Catalog {
    Catalog::load(
        PackDirs {
            bundled: None,
            dev: None,
            user: store.data_dir().packs_dir(),
        },
        store,
    )
    .unwrap()
}

fn ms(year: i32, month: u8, day: u8, hour: i64, minute: i64) -> i64 {
    Date::new(year, month, day).unwrap().unix_ms() + (hour * 60 + minute) * 60_000
}

fn record(
    store: &Store,
    clock: &ManualClock,
    at: i64,
    slug: &str,
    mode: Mode,
    verdict: &str,
    elapsed_seconds: Option<u64>,
) {
    clock.set(at);
    let new = NewSubmission {
        slug: slug.into(),
        language: progress::LANGUAGE.into(),
        mode,
        code: String::new(),
        verdict: verdict.into(),
        passed: 1,
        total: 1,
        runtime_ns: Some(1_000_000),
        memory_kb: None,
        ref_ratio: None,
        error: None,
        elapsed_seconds,
    };
    progress::record_submission(store, &new, &[]).unwrap();
}

fn is_child(test: &str) -> bool {
    std::env::var("MORECODE_STATS_CHILD").ok().as_deref() == Some(test)
}

/// Runs `test` in a fresh test process with `TZ` (and `env`) set: SQLite's localtime reads the
/// process's time zone, so a child process keeps the other tests' environment untouched.
fn run_child(test: &str, tz: &str, env: &[(&str, &str)]) {
    let mut command = Command::new(std::env::current_exe().unwrap());
    command
        .env("MORECODE_STATS_CHILD", test)
        .env("TZ", tz)
        .args(["--exact", test, "--nocapture"]);
    for (key, value) in env {
        command.env(key, value);
    }
    let status = command.status().unwrap();
    assert!(status.success(), "{test} under TZ={tz} failed");
}

fn week_rows(stats: &Stats) -> Vec<(String, usize, usize)> {
    stats
        .weeks
        .iter()
        .map(|week| (week.start.to_string(), week.new, week.reviewed))
        .collect()
}

#[test]
fn a_history_written_out_by_hand_counts_the_numbers_by_hand() {
    const TEST: &str = "a_history_written_out_by_hand_counts_the_numbers_by_hand";
    if !is_child(TEST) {
        run_child(TEST, "UTC", &[]);
        return;
    }

    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::new(ms(2026, 12, 14, 12, 0)));
    let store = open(tmp.path(), &clock);
    let packs = store.data_dir().packs_dir();
    let spec = |slug: &str, difficulty: Difficulty, topics: &[&str]| Spec {
        slug: slug.into(),
        title: slug.into(),
        difficulty,
        topics: topics.iter().map(|topic| (*topic).to_owned()).collect(),
    };
    write_pack(
        &packs,
        "local",
        &[
            spec("alpha-easy1", Difficulty::Easy, &["Alpha"]),
            spec("alpha-med2", Difficulty::Medium, &["Alpha", "Gamma"]),
            spec("alpha-hard3", Difficulty::Hard, &["Alpha"]),
            spec("alpha-extra4", Difficulty::Easy, &["Alpha"]),
            spec("beta-easy5", Difficulty::Easy, &["Beta"]),
            spec("beta-med6", Difficulty::Medium, &["Beta", "Alpha"]),
            spec("gamma-hard7", Difficulty::Hard, &["Gamma"]),
            spec("solo-easy8", Difficulty::Easy, &["Solo"]),
        ],
    );
    write_pack(
        &packs,
        "leaving",
        &[spec("gone-hard", Difficulty::Hard, &["Gone"])],
    );
    let mut catalog = user_catalog(&store);

    // Failed first, then accepted twice on the same day (the second time saved, not a review),
    // then accepted on a later day without a time.
    record(
        &store,
        &clock,
        ms(2026, 10, 5, 10, 0),
        "alpha-easy1",
        Mode::Submit,
        "wrong_answer",
        None,
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 6, 9, 0),
        "alpha-easy1",
        Mode::Submit,
        progress::ACCEPTED,
        Some(300),
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 6, 15, 0),
        "alpha-easy1",
        Mode::Submit,
        progress::ACCEPTED,
        Some(120),
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 13, 11, 0),
        "alpha-easy1",
        Mode::Submit,
        progress::ACCEPTED,
        None,
    );

    // internal_error is skipped when looking for the first Submit: this one is right first time.
    record(
        &store,
        &clock,
        ms(2026, 10, 7, 8, 0),
        "alpha-med2",
        Mode::Submit,
        "internal_error",
        None,
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 7, 9, 0),
        "alpha-med2",
        Mode::Submit,
        progress::ACCEPTED,
        Some(240),
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 14, 10, 0),
        "alpha-med2",
        Mode::Submit,
        progress::ACCEPTED,
        Some(600),
    );

    // Only a Run: not solved, no first Submit, no solve time.
    record(
        &store,
        &clock,
        ms(2026, 10, 8, 12, 0),
        "alpha-hard3",
        Mode::Run,
        progress::ACCEPTED,
        None,
    );

    // Solved without a time in the oldest week, then reviewed with a time.
    record(
        &store,
        &clock,
        ms(2026, 9, 29, 12, 0),
        "alpha-extra4",
        Mode::Submit,
        progress::ACCEPTED,
        None,
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 6, 12, 0),
        "alpha-extra4",
        Mode::Submit,
        progress::ACCEPTED,
        Some(180),
    );

    record(
        &store,
        &clock,
        ms(2026, 10, 8, 13, 0),
        "beta-easy5",
        Mode::Submit,
        progress::ACCEPTED,
        Some(60),
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 8, 14, 0),
        "beta-med6",
        Mode::Run,
        "wrong_answer",
        None,
    );

    // Solved with no timed solve at all.
    record(
        &store,
        &clock,
        ms(2026, 10, 20, 9, 0),
        "gamma-hard7",
        Mode::Submit,
        progress::ACCEPTED,
        None,
    );

    // Solved before the 12 weeks: it counts in the totals and topics, not in the weeks.
    record(
        &store,
        &clock,
        ms(2026, 9, 15, 12, 0),
        "solo-easy8",
        Mode::Submit,
        progress::ACCEPTED,
        Some(50),
    );

    // A problem that leaves its pack: its solves stay in the weeks, not in the totals or topics.
    record(
        &store,
        &clock,
        ms(2026, 10, 9, 9, 0),
        "gone-hard",
        Mode::Submit,
        progress::ACCEPTED,
        Some(30),
    );
    record(
        &store,
        &clock,
        ms(2026, 10, 10, 9, 0),
        "gone-hard",
        Mode::Submit,
        progress::ACCEPTED,
        Some(40),
    );
    fs::remove_dir_all(packs.join("leaving")).unwrap();
    catalog.reload(&store).unwrap();
    assert_eq!(catalog.len(), 8);

    clock.set(ms(2026, 12, 14, 12, 0));
    let stats = progress::stats(&store).unwrap();

    assert_eq!(
        (stats.solved, stats.total),
        (6, 8),
        "Solved: 6 of the 8 loaded problems; gone-hard is out"
    );
    let d = stats.by_difficulty;
    assert_eq!((d.easy.solved, d.easy.total), (4, 4));
    assert_eq!((d.medium.solved, d.medium.total), (1, 2));
    assert_eq!((d.hard.solved, d.hard.total), (1, 2));

    assert_eq!(
        week_rows(&stats),
        [
            ("2026-09-28".to_owned(), 1, 0),
            ("2026-10-05".to_owned(), 4, 2),
            ("2026-10-12".to_owned(), 0, 2),
            ("2026-10-19".to_owned(), 1, 0),
            ("2026-10-26".to_owned(), 0, 0),
            ("2026-11-02".to_owned(), 0, 0),
            ("2026-11-09".to_owned(), 0, 0),
            ("2026-11-16".to_owned(), 0, 0),
            ("2026-11-23".to_owned(), 0, 0),
            ("2026-11-30".to_owned(), 0, 0),
            ("2026-12-07".to_owned(), 0, 0),
            ("2026-12-14".to_owned(), 0, 0),
        ],
        "new/reviewed by week; a second accepted Submit on the same day is not a review, \
         a problem that left its pack stays in the weeks, gone-hard's new and review are in \
         the week of 5 October"
    );

    let topics: Vec<_> = stats
        .topics
        .iter()
        .map(|topic| {
            (
                topic.name.as_str(),
                topic.solved,
                topic.total,
                topic.right_first_time,
                topic.usual_time_seconds,
                topic.ranked,
            )
        })
        .collect();
    assert_eq!(
        topics,
        [
            ("Alpha", 3, 4, 2, Some(240.0), true),
            ("Beta", 1, 2, 1, Some(60.0), false),
            ("Gamma", 1, 1, 1, None, false),
            ("Solo", 1, 1, 1, Some(50.0), false),
        ],
        "main topics only; right first time; the median of the timed solves (120, 180, 240, \
         300, 600); a topic with no timed solve has no usual time; ranked at three solved; \
         unranked by name"
    );
}

fn problem(slug: &str, topic: &str) -> StatsProblem {
    StatsProblem {
        slug: slug.into(),
        difficulty: Difficulty::Easy,
        subject: Subject::Algorithms,
        topic: Some(topic.into()),
    }
}

/// Builds problems and their submissions for one topic: `total` problems, `solved` of them
/// solved, `right` of those right first time, and one timed accepted Submit per entry in `times`
/// (the others solved without a time).
fn add_topic(
    problems: &mut Vec<StatsProblem>,
    submissions: &mut Vec<StatsSubmission>,
    next_id: &mut i64,
    name: &str,
    (total, solved, right, times): (usize, usize, usize, &[u64]),
) {
    let today = Date::new(2026, 12, 14).unwrap();
    for i in 0..total {
        let slug = format!("{name}-{i}");
        problems.push(problem(&slug, name));
        if i >= solved {
            continue;
        }
        if i >= right {
            *next_id += 1;
            submissions.push(StatsSubmission {
                id: *next_id,
                slug: slug.clone(),
                mode: Mode::Submit,
                verdict: "wrong_answer".into(),
                day: today,
                solve_time_seconds: None,
            });
        }
        *next_id += 1;
        submissions.push(StatsSubmission {
            id: *next_id,
            slug,
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: today,
            solve_time_seconds: times.get(i).copied(),
        });
    }
}

fn order(entries: &[(&str, usize, usize, usize, &[u64])]) -> Vec<String> {
    let mut problems = Vec::new();
    let mut submissions = Vec::new();
    let mut next_id = 0;
    for &(name, total, solved, right, times) in entries {
        add_topic(
            &mut problems,
            &mut submissions,
            &mut next_id,
            name,
            (total, solved, right, times),
        );
    }
    let stats = count_stats(&problems, &submissions, Date::new(2026, 12, 14).unwrap());
    stats.topics.into_iter().map(|topic| topic.name).collect()
}

#[test]
fn ranked_topics_come_first_weakest_first_and_unranked_after_by_name() {
    // Ranked before unranked, even when the unranked name comes first.
    assert_eq!(
        order(&[
            ("Beta", 4, 2, 2, &[10, 10]),
            ("Alpha", 4, 2, 2, &[10, 10]),
            ("Zeta", 3, 3, 3, &[10, 10, 10]),
        ]),
        ["Zeta", "Alpha", "Beta"]
    );

    // The smallest share right first time first; 1/3 equals 2/6 (the tie goes to the name).
    assert_eq!(
        order(&[
            ("Strong", 3, 3, 2, &[10, 10, 10]),
            ("Tie B", 6, 6, 2, &[10, 10, 10, 10, 10, 10]),
            ("Tie A", 3, 3, 1, &[10, 10, 10]),
            ("Weak", 3, 3, 0, &[10, 10, 10]),
        ]),
        ["Weak", "Tie A", "Tie B", "Strong"]
    );

    // The same share: the longer usual time first, then a topic with no time after those with one.
    assert_eq!(
        order(&[
            ("No time", 3, 3, 1, &[]),
            ("Short", 3, 3, 1, &[100, 100, 100]),
            ("Long", 3, 3, 1, &[300, 300, 300]),
        ]),
        ["Long", "Short", "No time"]
    );

    // The same share and usual time: by name.
    assert_eq!(
        order(&[
            ("Zeta", 3, 3, 1, &[50, 50, 50]),
            ("Alpha", 3, 3, 1, &[50, 50, 50]),
        ]),
        ["Alpha", "Zeta"]
    );

    // Unranked topics are by name alone, whatever their share or time.
    assert_eq!(
        order(&[
            ("Beta", 5, 2, 0, &[9_000, 9_000]),
            ("Alpha", 5, 2, 2, &[1, 1]),
        ]),
        ["Alpha", "Beta"]
    );

    // Three solved ranks a topic; two does not.
    assert_eq!(
        order(&[("Almost", 3, 2, 2, &[]), ("Ranked", 3, 3, 0, &[])]),
        ["Ranked", "Almost"]
    );
}

#[test]
fn usual_time_is_the_median_with_the_halfway_of_an_even_count() {
    let today = Date::new(2026, 12, 14).unwrap();
    let problems = vec![problem("a", "Math"), problem("b", "Empty")];
    let submissions = vec![
        StatsSubmission {
            id: 1,
            slug: "a".into(),
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: today,
            solve_time_seconds: Some(10),
        },
        StatsSubmission {
            id: 2,
            slug: "a".into(),
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: today,
            solve_time_seconds: Some(20),
        },
        // Not a timed solve: a Run, a failed Submit and an accepted Submit without a time.
        StatsSubmission {
            id: 3,
            slug: "a".into(),
            mode: Mode::Run,
            verdict: progress::ACCEPTED.into(),
            day: today,
            solve_time_seconds: Some(999),
        },
        StatsSubmission {
            id: 4,
            slug: "a".into(),
            mode: Mode::Submit,
            verdict: "wrong_answer".into(),
            day: today,
            solve_time_seconds: Some(999),
        },
        StatsSubmission {
            id: 5,
            slug: "a".into(),
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: today,
            solve_time_seconds: None,
        },
        StatsSubmission {
            id: 6,
            slug: "b".into(),
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: today,
            solve_time_seconds: None,
        },
    ];
    let stats = count_stats(&problems, &submissions, today);
    assert_eq!(stats.topics[0].name, "Empty");
    assert_eq!(stats.topics[0].usual_time_seconds, None);
    assert_eq!(stats.topics[1].name, "Math");
    assert_eq!(stats.topics[1].usual_time_seconds, Some(15.0));
}

#[test]
fn an_empty_history_answers_zeros_and_no_topic_is_ranked() {
    let pure = count_stats(
        &[
            StatsProblem {
                slug: "one".into(),
                difficulty: Difficulty::Hard,
                subject: Subject::Algorithms,
                topic: Some("Math".into()),
            },
            StatsProblem {
                slug: "two".into(),
                difficulty: Difficulty::Easy,
                subject: Subject::Algorithms,
                topic: None,
            },
        ],
        &[],
        Date::new(2026, 12, 14).unwrap(),
    );
    assert_eq!((pure.solved, pure.total), (0, 2));
    assert_eq!(
        (
            pure.by_difficulty.hard.solved,
            pure.by_difficulty.hard.total
        ),
        (0, 1)
    );
    assert_eq!(
        (
            pure.by_difficulty.easy.solved,
            pure.by_difficulty.easy.total
        ),
        (0, 1)
    );
    assert_eq!(pure.weeks.len(), 12);
    assert!(
        pure.weeks
            .iter()
            .all(|week| week.new == 0 && week.reviewed == 0)
    );
    assert_eq!(
        pure.topics
            .iter()
            .map(|topic| (
                topic.name.as_str(),
                topic.solved,
                topic.total,
                topic.right_first_time,
                topic.usual_time_seconds,
                topic.ranked
            ))
            .collect::<Vec<_>>(),
        [("Math", 0, 1, 0, None, false)]
    );

    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::new(ms(2026, 12, 14, 12, 0)));
    let store = open(tmp.path(), &clock);
    let stats = progress::stats(&store).unwrap();
    assert_eq!((stats.solved, stats.total), (0, 0));
    assert_eq!(stats.weeks.len(), 12);
    assert!(stats.topics.is_empty());
}

#[test]
fn there_are_always_twelve_weeks_from_this_one_oldest_first() {
    let today = Date::new(2026, 12, 16).unwrap(); // a Wednesday
    let empty = count_stats(&[], &[], today);
    let starts: Vec<String> = empty
        .weeks
        .iter()
        .map(|week| week.start.to_string())
        .collect();
    assert_eq!(starts.len(), 12);
    assert_eq!(starts.first().unwrap(), "2026-09-28");
    assert_eq!(
        starts.last().unwrap(),
        "2026-12-14",
        "this week begins on its Monday"
    );

    let mut submissions = vec![
        StatsSubmission {
            id: 1,
            slug: "sunday".into(),
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: Date::new(2026, 12, 13).unwrap(), // Sunday 23:30's day
            solve_time_seconds: None,
        },
        StatsSubmission {
            id: 2,
            slug: "sunday".into(),
            mode: Mode::Submit,
            verdict: progress::ACCEPTED.into(),
            day: Date::new(2026, 12, 14).unwrap(), // Monday 00:30's day
            solve_time_seconds: None,
        },
    ];
    let stats = count_stats(&[], &submissions, today);
    let last_two = &stats.weeks[stats.weeks.len() - 2..];
    assert_eq!(
        (
            last_two[0].start.to_string().as_str(),
            last_two[0].new,
            last_two[0].reviewed
        ),
        ("2026-12-07", 1, 0)
    );
    assert_eq!(
        (
            last_two[1].start.to_string().as_str(),
            last_two[1].new,
            last_two[1].reviewed
        ),
        ("2026-12-14", 0, 1)
    );
    submissions.clear();
}

#[test]
fn timezone_child() {
    let Ok(case) = std::env::var("MORECODE_STATS_TZ_CASE") else {
        return;
    };
    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::new(0));
    let store = open(tmp.path(), &clock);

    let local_date = |at: i64| store.local_date(at).unwrap().to_string();
    if case == "new_york" {
        // A time zone west of UTC, over the change to summer time on 8 March 2026 (EST -5,
        // then EDT -4). All three UTC moments are well into 8 or 9 March.
        let saturday_night = Date::new(2026, 3, 8).unwrap().unix_ms() + ms(1970, 1, 1, 4, 30);
        let sunday_night = Date::new(2026, 3, 9).unwrap().unix_ms() + ms(1970, 1, 1, 3, 30);
        let monday_early = Date::new(2026, 3, 9).unwrap().unix_ms() + ms(1970, 1, 1, 4, 30);
        assert_eq!(local_date(saturday_night), "2026-03-07");
        assert_eq!(local_date(sunday_night), "2026-03-08");
        assert_eq!(local_date(monday_early), "2026-03-09");

        // Sunday 23:30 and Monday 00:30 local, in different weeks. In UTC both are Monday 9
        // March, the same week: the weeks follow the user's calendar.
        record(
            &store,
            &clock,
            sunday_night,
            "one",
            Mode::Submit,
            progress::ACCEPTED,
            None,
        );
        record(
            &store,
            &clock,
            monday_early,
            "one",
            Mode::Submit,
            progress::ACCEPTED,
            None,
        );
        clock.set(monday_early);
    } else {
        // A time zone east of UTC (JST, UTC+9). Both moments are on Sunday 8 March in UTC.
        let sunday_night = Date::new(2026, 3, 8).unwrap().unix_ms() + ms(1970, 1, 1, 14, 30);
        let monday_early = Date::new(2026, 3, 8).unwrap().unix_ms() + ms(1970, 1, 1, 15, 30);
        assert_eq!(local_date(sunday_night), "2026-03-08");
        assert_eq!(local_date(monday_early), "2026-03-09");

        record(
            &store,
            &clock,
            sunday_night,
            "one",
            Mode::Submit,
            progress::ACCEPTED,
            None,
        );
        record(
            &store,
            &clock,
            monday_early,
            "one",
            Mode::Submit,
            progress::ACCEPTED,
            None,
        );
        clock.set(monday_early);
    }

    let stats = progress::stats(&store).unwrap();
    let last_two = &stats.weeks[stats.weeks.len() - 2..];
    assert_eq!(
        (
            last_two[0].start.to_string().as_str(),
            last_two[0].new,
            last_two[0].reviewed
        ),
        ("2026-03-02", 1, 0),
        "{case}: Sunday 23:30 is in the week before"
    );
    assert_eq!(
        (
            last_two[1].start.to_string().as_str(),
            last_two[1].new,
            last_two[1].reviewed
        ),
        ("2026-03-09", 0, 1),
        "{case}: Monday 00:30 is in the next week and is a review"
    );
}

#[test]
fn sunday_and_monday_night_are_different_weeks_west_of_utc_over_summer_time() {
    run_child(
        "timezone_child",
        "EST5EDT,M3.2.0,M11.1.0",
        &[("MORECODE_STATS_TZ_CASE", "new_york")],
    );
}

#[test]
fn sunday_and_monday_night_are_different_weeks_east_of_utc() {
    run_child(
        "timezone_child",
        "JST-9",
        &[("MORECODE_STATS_TZ_CASE", "tokyo")],
    );
}
