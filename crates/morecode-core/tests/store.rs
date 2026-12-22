//! The store's acceptance tests. Every test works in its own temporary directory.

mod deep;

use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Barrier, mpsc};
use std::thread;
use std::time::Duration;

use morecode_core::store::{
    CaseOrigin, CaseResult, DataDir, Date, Difficulty, IndexProblem, LATEST_VERSION, ManualClock,
    Mode, NewCustomCase, NewSubmission, Progress, Status, Store, StoreError, backup::KEEP_DAILY,
};
use proptest::prelude::*;
use rusqlite::Connection;
use tempfile::TempDir;

const DAY_MS: i64 = 86_400_000;

fn start() -> Date {
    Date::new(2026, 12, 10).unwrap()
}

fn open_at(root: &Path, clock: &Arc<ManualClock>) -> Store {
    Store::open_with_clock(DataDir::new(root), clock.clone()).unwrap()
}

fn fresh() -> (TempDir, Arc<ManualClock>, Store) {
    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::at(start()));
    let store = open_at(tmp.path(), &clock);
    (tmp, clock, store)
}

fn submission(slug: &str, verdict: &str) -> NewSubmission {
    NewSubmission {
        slug: slug.into(),
        language: "python".into(),
        mode: Mode::Submit,
        code: "def f():\n    return 1\n".into(),
        verdict: verdict.into(),
        passed: 3,
        total: 4,
        runtime_ns: Some(1_250_000),
        memory_kb: Some(9_216),
        ref_ratio: Some(1.5),
        error: None,
        elapsed_seconds: None,
    }
}

fn problem(slug: &str, title: &str, difficulty: Difficulty, topics: &[&str]) -> IndexProblem {
    IndexProblem {
        slug: slug.into(),
        pack: "starter".into(),
        position: 0,
        title: title.into(),
        difficulty,
        limits: r#"{"time_multiplier":3,"memory_mb":256}"#.into(),
        hash: format!("hash-of-{slug}"),
        topics: topics.iter().map(|t| (*t).to_owned()).collect(),
    }
}

/// The schema as SQL text, plus `user_version`: two equal dumps mean nothing changed.
fn schema(path: &Path) -> (i64, Vec<String>) {
    let conn = Connection::open(path).unwrap();
    let version = conn
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .unwrap();
    let mut stmt = conn
        .prepare("SELECT type || ' ' || name || ' ' || coalesce(sql, '') FROM sqlite_schema ORDER BY type, name")
        .unwrap();
    let objects = stmt
        .query_map([], |row| row.get(0))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap();
    (version, objects)
}

fn table_names(path: &Path) -> Vec<String> {
    let conn = Connection::open(path).unwrap();
    let mut stmt = conn
        .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
        .unwrap();
    stmt.query_map([], |row| row.get(0))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap()
}

/// Write one row in every user table, and fill the index.
fn fill(store: &Store) -> i64 {
    let id = store
        .insert_submission(
            &submission("two-sum", "wrong_answer"),
            &[CaseResult {
                name: "1".into(),
                verdict: "wrong_answer".into(),
                input: Some("[2,7,11,15]\n9".into()),
                expected: Some("[0,1]".into()),
                output: Some("[1,0]".into()),
                message: Some("the order is wrong".into()),
                ..CaseResult::default()
            }],
        )
        .unwrap();
    store
        .save_progress(&Progress {
            status: Status::Solved,
            starred: true,
            best_submission: Some(id),
            solved_at: Some(42),
            time_spent_ms: 90_000,
            ..Progress::new("two-sum")
        })
        .unwrap();
    store.save_draft("two-sum", "python", "print(1)").unwrap();
    store
        .add_custom_case(&NewCustomCase {
            slug: "two-sum".into(),
            input: "[3,3]\n6".into(),
            expected: Some("[0,1]".into()),
            origin: CaseOrigin::Kept,
            source_submission: Some(id),
        })
        .unwrap();
    store.set_setting("theme", "\"paper-dark\"").unwrap();
    store.mark_lesson_read("big-o").unwrap();
    store
        .record_quiz_attempt("choosing-a-cache", &[1, 0], 2, 2)
        .unwrap();
    store
        .replace_index(&[problem(
            "two-sum",
            "Two Sum",
            Difficulty::Easy,
            &["array", "hash-map"],
        )])
        .unwrap();
    id
}

/// Everything in the user tables, as values.
#[derive(Debug, PartialEq)]
struct UserData {
    submissions: Vec<morecode_core::store::Submission>,
    cases: Vec<Vec<CaseResult>>,
    progress: Vec<Progress>,
    draft: Option<morecode_core::store::Draft>,
    custom: Vec<morecode_core::store::CustomCase>,
    settings: Vec<(String, String)>,
    lesson_reads: std::collections::BTreeMap<String, i64>,
    quizzes: std::collections::BTreeMap<String, morecode_core::store::QuizRecord>,
}

fn user_data(store: &Store) -> UserData {
    let submissions = store.submissions(None, None).unwrap();
    let cases = submissions
        .iter()
        .map(|s| store.submission_cases(s.id).unwrap())
        .collect();
    UserData {
        submissions,
        cases,
        progress: store.all_progress().unwrap(),
        draft: store.draft("two-sum", "python").unwrap(),
        custom: store.custom_cases("two-sum").unwrap(),
        settings: store.settings().unwrap(),
        lesson_reads: store.lesson_reads().unwrap(),
        quizzes: store.quiz_records().unwrap(),
    }
}

#[test]
fn an_empty_file_migrates_to_the_latest_version_and_reopening_is_a_no_op() {
    let tmp = TempDir::new().unwrap();
    let dir = DataDir::new(tmp.path());
    fs::write(dir.db_path(), b"").unwrap();
    let clock = Arc::new(ManualClock::at(start()));

    let store = open_at(tmp.path(), &clock);
    let report = store.open_report().clone();
    assert_eq!(report.from_version, 0);
    assert_eq!(report.to_version, LATEST_VERSION);
    assert!(report.index_recreated);
    assert_eq!(report.pre_migration_backup, None);
    assert_eq!(report.journal_mode, "wal");
    drop(store);

    let before = schema(&dir.db_path());
    assert_eq!(before.0, LATEST_VERSION);
    let store = open_at(tmp.path(), &clock);
    let report = store.open_report();
    assert_eq!(report.from_version, LATEST_VERSION);
    assert!(!report.index_recreated);
    assert_eq!(report.pre_migration_backup, None);
    drop(store);
    assert_eq!(schema(&dir.db_path()), before);
    assert!(!dir.backups_dir().exists(), "a no-op open writes no backup");
}

#[test]
fn the_data_directory_is_created() {
    let tmp = TempDir::new().unwrap();
    let root = tmp.path().join("a/b/morecode");
    let clock = Arc::new(ManualClock::at(start()));
    let store = open_at(&root, &clock);
    assert!(root.join("morecode.db").is_file());
    assert_eq!(store.data_dir().root(), root);
}

#[cfg(unix)]
#[test]
fn the_data_and_backup_directories_are_private() {
    use std::os::unix::fs::PermissionsExt;
    let tmp = TempDir::new().unwrap();
    let root = tmp.path().join("morecode");
    let clock = Arc::new(ManualClock::at(start()));
    let store = open_at(&root, &clock);
    store.daily_backup().unwrap();
    for dir in [root.clone(), root.join("backups")] {
        let mode = fs::metadata(&dir).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode, 0o700, "{}", dir.display());
    }
}

#[test]
fn deleting_the_index_tables_and_reopening_loses_no_user_data() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    let before = user_data(&store);
    drop(store);

    let conn = Connection::open(tmp.path().join("morecode.db")).unwrap();
    conn.execute_batch(
        "DROP TABLE problem_topics; DROP TABLE problems_fts; DROP TABLE problems; DROP TABLE index_meta;",
    )
    .unwrap();
    drop(conn);

    let store = open_at(tmp.path(), &clock);
    assert!(store.open_report().index_recreated);
    assert_eq!(user_data(&store), before);
    assert_eq!(store.problems().unwrap(), vec![]);
    assert_eq!(store.search_titles("two").unwrap(), Vec::<String>::new());
}

#[test]
fn losing_one_index_table_rebuilds_them_all() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    let before = user_data(&store);
    drop(store);

    let conn = Connection::open(tmp.path().join("morecode.db")).unwrap();
    conn.execute_batch("DROP TABLE problems_fts;").unwrap();
    drop(conn);

    let store = open_at(tmp.path(), &clock);
    assert!(store.open_report().index_recreated);
    assert_eq!(store.problems().unwrap(), vec![]);
    assert_eq!(user_data(&store), before);
}

#[test]
fn a_newer_database_is_refused_and_left_untouched() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    drop(store);
    let path = tmp.path().join("morecode.db");
    let conn = Connection::open(&path).unwrap();
    conn.pragma_update(None, "user_version", LATEST_VERSION + 1)
        .unwrap();
    drop(conn);
    let bytes = fs::read(&path).unwrap();

    let err = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone()).unwrap_err();
    assert!(
        matches!(err, StoreError::SchemaTooNew { found, supported, .. }
            if found == LATEST_VERSION + 1 && supported == LATEST_VERSION),
        "{err}"
    );
    assert_eq!(fs::read(&path).unwrap(), bytes);
}

#[test]
fn a_file_that_is_not_a_database_is_refused_and_left_untouched() {
    let tmp = TempDir::new().unwrap();
    let path = tmp.path().join("morecode.db");
    let junk = vec![0x5a_u8; 8192];
    fs::write(&path, &junk).unwrap();
    let clock = Arc::new(ManualClock::at(start()));
    assert!(Store::open_with_clock(DataDir::new(tmp.path()), clock).is_err());
    assert_eq!(fs::read(&path).unwrap(), junk);
}

#[test]
fn user_data_survives_reopening() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    let before = user_data(&store);
    drop(store);
    let store = open_at(tmp.path(), &clock);
    assert_eq!(user_data(&store), before);
    assert_eq!(
        store.problems().unwrap().len(),
        1,
        "the index stays filled too"
    );
}

#[test]
fn many_stores_can_open_a_new_database_at_once() {
    for _ in 0..5 {
        let tmp = TempDir::new().unwrap();
        let clock = Arc::new(ManualClock::at(start()));
        let ready = Arc::new(Barrier::new(8));
        let opens: Vec<_> = (0..8)
            .map(|_| {
                let (root, clock, ready) = (tmp.path().to_owned(), clock.clone(), ready.clone());
                thread::spawn(move || {
                    ready.wait();
                    Store::open_with_clock(DataDir::new(root), clock)
                        .map(|store| store.open_report().journal_mode.clone())
                })
            })
            .collect();
        for open in opens {
            assert_eq!(open.join().unwrap().unwrap(), "wal");
        }
    }
}

#[test]
fn two_stores_on_one_directory_see_each_others_writes() {
    let (tmp, clock, a) = fresh();
    let b = open_at(tmp.path(), &clock);
    a.save_draft("two-sum", "python", "x = 1").unwrap();
    assert_eq!(b.draft("two-sum", "python").unwrap().unwrap().code, "x = 1");
    b.set_starred("two-sum", true).unwrap();
    assert!(a.progress("two-sum").unwrap().unwrap().starred);
}

#[test]
fn submissions_record_the_clock_and_their_cases_in_order() {
    let (_tmp, clock, store) = fresh();
    let cases: Vec<CaseResult> = (0..5)
        .map(|i| CaseResult {
            name: format!("case-{i}"),
            verdict: "accepted".into(),
            time_ns: Some(i * 10),
            ..CaseResult::default()
        })
        .collect();
    let first = store
        .insert_submission(&submission("a", "accepted"), &cases)
        .unwrap();
    clock.advance(1_000);
    let second = store
        .insert_submission(&submission("b", "accepted"), &[])
        .unwrap();
    assert!(second > first);

    let got = store.submission(first).unwrap().unwrap();
    assert_eq!(got.created_at, start().unix_ms());
    assert_eq!(store.submission_cases(first).unwrap(), cases);
    assert_eq!(
        store.submission(second).unwrap().unwrap().created_at,
        start().unix_ms() + 1_000
    );
    assert_eq!(store.submission(second + 1).unwrap(), None);

    let only_b: Vec<i64> = store
        .submissions(Some("b"), None)
        .unwrap()
        .iter()
        .map(|s| s.id)
        .collect();
    assert_eq!(only_b, vec![second]);
}

#[test]
fn history_is_newest_first_and_can_be_limited() {
    let (_tmp, _clock, store) = fresh();
    let ids: Vec<i64> = ["a", "b", "a", "a", "b"]
        .iter()
        .map(|slug| {
            store
                .insert_submission(&submission(slug, "accepted"), &[])
                .unwrap()
        })
        .collect();
    let read = |slug, limit| -> Vec<i64> {
        store
            .submissions(slug, limit)
            .unwrap()
            .iter()
            .map(|s| s.id)
            .collect()
    };
    assert_eq!(read(None, None), [ids[4], ids[3], ids[2], ids[1], ids[0]]);
    assert_eq!(read(None, Some(2)), [ids[4], ids[3]]);
    assert_eq!(read(Some("a"), None), [ids[3], ids[2], ids[0]]);
    assert_eq!(read(Some("a"), Some(2)), [ids[3], ids[2]]);
    assert_eq!(read(Some("b"), Some(10)), [ids[4], ids[1]]);
    assert_eq!(read(Some("a"), Some(0)), Vec::<i64>::new());
    assert_eq!(read(Some("c"), None), Vec::<i64>::new());
}

#[test]
fn a_non_finite_or_negative_ref_ratio_is_refused() {
    let (_tmp, _clock, store) = fresh();
    for ratio in [
        f64::NAN,
        f64::INFINITY,
        f64::NEG_INFINITY,
        -1.0,
        -f64::MIN_POSITIVE,
    ] {
        let bad = NewSubmission {
            ref_ratio: Some(ratio),
            ..submission("a", "accepted")
        };
        assert!(matches!(
            store.insert_submission(&bad, &[]),
            Err(StoreError::Invalid {
                field: "ref_ratio",
                ..
            })
        ));
    }
    assert_eq!(store.submissions(None, None).unwrap(), vec![]);
}

#[test]
fn a_failing_case_insert_rolls_back_the_submission() {
    let (_tmp, _clock, store) = fresh();
    let too_big = CaseResult {
        time_ns: Some(u64::MAX),
        ..CaseResult::default()
    };
    assert!(
        store
            .insert_submission(&submission("a", "accepted"), &[too_big])
            .is_err()
    );
    assert_eq!(store.submissions(None, None).unwrap(), vec![]);
}

#[test]
fn progress_rows_round_trip_and_starring_keeps_the_rest() {
    let (_tmp, _clock, store) = fresh();
    assert_eq!(store.progress("a").unwrap(), None);
    store.set_starred("a", true).unwrap();
    assert_eq!(
        store.progress("a").unwrap(),
        Some(Progress {
            starred: true,
            ..Progress::new("a")
        })
    );

    let id = store
        .insert_submission(&submission("a", "accepted"), &[])
        .unwrap();
    let solved = Progress {
        status: Status::Solved,
        starred: true,
        best_submission: Some(id),
        solved_at: Some(7),
        time_spent_ms: 1_000,
        ..Progress::new("a")
    };
    store.save_progress(&solved).unwrap();
    store.set_starred("a", false).unwrap();
    assert_eq!(
        store.progress("a").unwrap(),
        Some(Progress {
            starred: false,
            ..solved.clone()
        })
    );
    store.save_progress(&Progress::new("b")).unwrap();
    let slugs: Vec<_> = store
        .all_progress()
        .unwrap()
        .into_iter()
        .map(|p| p.slug)
        .collect();
    assert_eq!(slugs, ["a", "b"]);
}

#[test]
fn progress_cannot_point_at_a_missing_submission() {
    let (_tmp, _clock, store) = fresh();
    let dangling = Progress {
        best_submission: Some(999),
        ..Progress::new("a")
    };
    assert!(store.save_progress(&dangling).is_err());
}

#[test]
fn drafts_are_per_problem_and_language() {
    let (_tmp, clock, store) = fresh();
    store.save_draft("a", "python", "one").unwrap();
    clock.advance(5);
    store.save_draft("a", "python", "two").unwrap();
    store.save_draft("a", "rust", "three").unwrap();
    let draft = store.draft("a", "python").unwrap().unwrap();
    assert_eq!(
        (draft.code.as_str(), draft.updated_at),
        ("two", start().unix_ms() + 5)
    );
    assert_eq!(store.draft("a", "rust").unwrap().unwrap().code, "three");
    assert_eq!(store.draft("b", "python").unwrap(), None);
    assert!(store.delete_draft("a", "python").unwrap());
    assert!(!store.delete_draft("a", "python").unwrap());
    assert_eq!(store.draft("a", "python").unwrap(), None);
}

#[test]
fn custom_cases_are_listed_oldest_first_and_deleted_by_id() {
    let (_tmp, _clock, store) = fresh();
    let typed = NewCustomCase {
        slug: "a".into(),
        input: "1".into(),
        expected: None,
        origin: CaseOrigin::Typed,
        source_submission: None,
    };
    let first = store.add_custom_case(&typed).unwrap();
    let second = store
        .add_custom_case(&NewCustomCase {
            input: "2".into(),
            ..typed.clone()
        })
        .unwrap();
    store
        .add_custom_case(&NewCustomCase {
            slug: "b".into(),
            ..typed.clone()
        })
        .unwrap();
    let inputs: Vec<_> = store
        .custom_cases("a")
        .unwrap()
        .into_iter()
        .map(|c| (c.id, c.input))
        .collect();
    assert_eq!(inputs, [(first, "1".to_owned()), (second, "2".to_owned())]);
    assert!(
        !store.delete_custom_case("b", first).unwrap(),
        "another problem's"
    );
    assert!(store.delete_custom_case("a", first).unwrap());
    assert!(!store.delete_custom_case("a", first).unwrap());
    assert_eq!(store.custom_cases("a").unwrap().len(), 1);
}

#[test]
fn settings_hold_one_value_per_key() {
    let (_tmp, _clock, store) = fresh();
    store.set_setting("workers", "2").unwrap();
    store.set_setting("theme", "\"paper\"").unwrap();
    store.set_setting("workers", "4").unwrap();
    assert_eq!(store.setting("workers").unwrap().as_deref(), Some("4"));
    assert_eq!(store.setting("missing").unwrap(), None);
    assert_eq!(
        store.settings().unwrap(),
        [
            ("theme".to_owned(), "\"paper\"".to_owned()),
            ("workers".to_owned(), "4".to_owned())
        ]
    );
    assert!(store.delete_setting("theme").unwrap());
    assert!(!store.delete_setting("theme").unwrap());
}

#[test]
fn the_app_opens_where_you_left_off_unless_told_not_to() {
    let (_tmp, _clock, store) = fresh();
    assert!(store.remember_place().unwrap(), "on by default");
    for (value, on) in [
        ("false", false),
        ("true", true),
        ("false", false),
        // Not a switch: back to the default, not an error.
        ("\"off\"", true),
        ("0", true),
    ] {
        store
            .set_setting(morecode_core::store::REMEMBER_PLACE_SETTING, value)
            .unwrap();
        assert_eq!(store.remember_place().unwrap(), on, "{value}");
    }
}

#[test]
fn the_timer_starts_when_you_type_unless_told_not_to() {
    let (_tmp, _clock, store) = fresh();
    assert!(store.timer_on_typing().unwrap(), "on by default");
    for (value, on) in [
        ("false", false),
        ("true", true),
        ("false", false),
        // Not a switch: back to the default, not an error.
        ("\"off\"", true),
        ("0", true),
    ] {
        store
            .set_setting(morecode_core::store::TIMER_ON_TYPING_SETTING, value)
            .unwrap();
        assert_eq!(store.timer_on_typing().unwrap(), on, "{value}");
    }
}

#[test]
fn no_section_is_folded_unless_told_so() {
    let (_tmp, _clock, store) = fresh();
    assert!(
        store.folded_sections().unwrap().is_empty(),
        "none by default"
    );
    for (value, folded) in [
        (r#"["system-design"]"#, vec!["system-design"]),
        (
            r#"["algorithms","system-design"]"#,
            vec!["algorithms", "system-design"],
        ),
        ("[]", vec![]),
        // Not a list of names: back to none, not an error.
        (r#""system-design""#, vec![]),
        ("true", vec![]),
        ("[1, 2]", vec![]),
    ] {
        store
            .set_setting(morecode_core::store::FOLDED_SECTIONS_SETTING, value)
            .unwrap();
        assert_eq!(store.folded_sections().unwrap(), folded, "{value}");
    }
}

#[test]
fn no_deck_is_open_unless_told_so() {
    let (_tmp, _clock, store) = fresh();
    assert!(store.open_decks().unwrap().is_empty(), "none by default");
    for (value, open) in [
        (
            r#"["system-design/foundations"]"#,
            vec!["system-design/foundations"],
        ),
        ("[]", vec![]),
        // Not a list of names: back to none, not an error.
        (r#""system-design/foundations""#, vec![]),
        ("[1]", vec![]),
    ] {
        store
            .set_setting(morecode_core::store::OPEN_DECKS_SETTING, value)
            .unwrap();
        assert_eq!(store.open_decks().unwrap(), open, "{value}");
    }
}

#[test]
fn no_topic_was_opened_or_folded_until_told_so() {
    let (_tmp, _clock, store) = fresh();
    assert_eq!(store.open_topics().unwrap(), None, "never chosen");
    for (value, open) in [
        (
            r#"["system-design/foundations"]"#,
            Some(vec!["system-design/foundations".to_owned()]),
        ),
        // Every one folded is a choice, and is not the same as none made.
        ("[]", Some(vec![])),
        // Not a list of names: back to never chosen, not an error.
        (r#""system-design/foundations""#, None),
        ("[1]", None),
    ] {
        store
            .set_setting(morecode_core::store::OPEN_TOPICS_SETTING, value)
            .unwrap();
        assert_eq!(store.open_topics().unwrap(), open, "{value}");
    }
}

#[test]
fn a_setting_that_is_not_json_is_refused() {
    let (_tmp, _clock, store) = fresh();
    store.set_setting("theme", "\"paper\"").unwrap();
    for bad in ["paper", "", "{", "1 2", "{\"a\": 1,}", "NaN"] {
        assert!(
            matches!(
                store.set_setting("theme", bad),
                Err(StoreError::Invalid { field: "value", .. })
            ),
            "{bad:?}"
        );
    }
    assert_eq!(
        store.setting("theme").unwrap().as_deref(),
        Some("\"paper\"")
    );
    for good in ["null", "true", " 4 ", "[1, \"x\"]", "{\"a\": {\"b\": 1.5}}"] {
        store.set_setting("other", good).unwrap();
    }
}

#[test]
fn the_index_is_replaced_whole_and_searched_by_title() {
    let (_tmp, _clock, store) = fresh();
    store
        .replace_index(&[
            problem(
                "two-sum",
                "Two Sum",
                Difficulty::Easy,
                &["hash-map", "array"],
            ),
            problem(
                "longest-substring",
                "Longest Substring Without Repeating Characters",
                Difficulty::Medium,
                &["sliding-window"],
            ),
            problem("three-sum", "3Sum", Difficulty::Medium, &[]),
        ])
        .unwrap();
    let two = store.problem("two-sum").unwrap().unwrap();
    assert_eq!(two.topics, ["hash-map", "array"], "in the order given");
    assert_eq!(two.difficulty, Difficulty::Easy);
    let slugs: Vec<_> = store
        .problems()
        .unwrap()
        .into_iter()
        .map(|p| p.slug)
        .collect();
    assert_eq!(
        slugs,
        ["longest-substring", "three-sum", "two-sum"],
        "equal positions fall back to the slug"
    );
    assert_eq!(store.problems().unwrap()[0].topics, ["sliding-window"]);
    assert_eq!(store.problems().unwrap()[2], two);

    assert_eq!(
        store.search_titles("long sub").unwrap(),
        ["longest-substring"]
    );
    assert_eq!(store.search_titles("SUM").unwrap(), ["two-sum"]);
    assert_eq!(store.search_titles("3sum").unwrap(), ["three-sum"]);
    assert_eq!(
        store.search_titles("repeat").unwrap(),
        ["longest-substring"]
    );
    assert_eq!(store.search_titles("").unwrap(), Vec::<String>::new());

    store
        .replace_index(&[problem("two-sum", "Two Sum II", Difficulty::Medium, &[])])
        .unwrap();
    assert_eq!(store.problems().unwrap().len(), 1);
    assert_eq!(store.problem("longest-substring").unwrap(), None);
    assert_eq!(
        store.problem("two-sum").unwrap().unwrap().topics,
        Vec::<String>::new()
    );
    assert_eq!(store.search_titles("long").unwrap(), Vec::<String>::new());
    assert_eq!(store.search_titles("two ii").unwrap(), ["two-sum"]);
}

#[test]
fn one_daily_backup_a_day_and_seven_are_kept() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    let backups = tmp.path().join("backups");

    let first = store.daily_backup().unwrap().unwrap();
    assert_eq!(first, backups.join("morecode-2026-12-10.db"));
    assert_eq!(
        store.daily_backup().unwrap(),
        None,
        "a second call the same day is a no-op"
    );

    // An unrelated file and a pre-migration copy are never pruned.
    fs::write(backups.join("notes.txt"), "mine").unwrap();
    fs::write(backups.join("morecode-before-v1-2020-01-01.db"), "old").unwrap();

    for _ in 0..10 {
        clock.advance(DAY_MS);
        store.daily_backup().unwrap().unwrap();
    }
    let kept: Vec<String> = store
        .daily_backups()
        .unwrap()
        .into_iter()
        .map(|(date, _)| date.to_string())
        .collect();
    assert_eq!(kept.len(), KEEP_DAILY);
    assert_eq!(kept.first().unwrap(), "2026-12-14");
    assert_eq!(kept.last().unwrap(), "2026-12-20");
    assert!(backups.join("notes.txt").exists());
    assert!(backups.join("morecode-before-v1-2020-01-01.db").exists());
    let leftovers: Vec<_> = fs::read_dir(&backups)
        .unwrap()
        .map(|e| e.unwrap().file_name().into_string().unwrap())
        .filter(|name| {
            name.contains("partial") || name.ends_with("-wal") || name.ends_with("-journal")
        })
        .collect();
    assert_eq!(leftovers, Vec::<String>::new());
}

#[test]
fn simultaneous_daily_backups_write_one_whole_copy() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    let big = "x".repeat(64 * 1024);
    for i in 0..16 {
        store.save_draft(&format!("p{i}"), "python", &big).unwrap();
    }
    drop(store);
    let backups = tmp.path().join("backups");
    for round in 0..5 {
        clock.advance(DAY_MS);
        let ready = Arc::new(Barrier::new(2));
        let calls: Vec<_> = (0..2)
            .map(|_| {
                let (root, clock, ready) = (tmp.path().to_owned(), clock.clone(), ready.clone());
                thread::spawn(move || {
                    let store = open_at(&root, &clock);
                    ready.wait();
                    store.daily_backup()
                })
            })
            .collect();
        let written: Vec<_> = calls
            .into_iter()
            .filter_map(|call| call.join().unwrap().unwrap())
            .collect();
        assert_eq!(
            written.len(),
            1,
            "round {round}: one call writes, the other finds it"
        );
        let copy = Connection::open(&written[0]).unwrap();
        let drafts: i64 = copy
            .query_row("SELECT count(*) FROM drafts", [], |row| row.get(0))
            .unwrap();
        assert_eq!(drafts, 17);
        let partials: Vec<_> = fs::read_dir(&backups)
            .unwrap()
            .map(|e| e.unwrap().file_name().into_string().unwrap())
            .filter(|name| name.contains("partial"))
            .collect();
        assert_eq!(partials, Vec::<String>::new());
    }
}

#[test]
fn future_dated_backups_never_make_todays_delete_itself() {
    let (tmp, _clock, store) = fresh();
    fill(&store);
    let backups = tmp.path().join("backups");
    fs::create_dir_all(&backups).unwrap();
    for day in 1..=7 {
        fs::write(backups.join(format!("morecode-2030-01-0{day}.db")), "later").unwrap();
    }
    let today = store.daily_backup().unwrap().unwrap();
    assert!(today.is_file(), "the backup just written is kept");
    let kept: Vec<String> = store
        .daily_backups()
        .unwrap()
        .into_iter()
        .map(|(date, _)| date.to_string())
        .collect();
    assert_eq!(
        kept,
        [
            "2026-12-10",
            "2030-01-02",
            "2030-01-03",
            "2030-01-04",
            "2030-01-05",
            "2030-01-06",
            "2030-01-07"
        ]
    );
}

#[test]
fn a_backup_restores_every_user_row_and_no_index_rows() {
    let (tmp, clock, store) = fresh();
    fill(&store);
    let before = user_data(&store);
    let backup = store.daily_backup().unwrap().unwrap();

    assert!(
        !table_names(&backup)
            .iter()
            .any(|t| t.starts_with("problem"))
    );
    let conn = Connection::open(&backup).unwrap();
    let mode: String = conn
        .query_row("PRAGMA journal_mode", [], |r| r.get(0))
        .unwrap();
    assert_eq!(mode, "delete");
    drop(conn);

    // The restore drill: the backup becomes the database of a new data directory.
    let restored = TempDir::new().unwrap();
    fs::copy(&backup, restored.path().join("morecode.db")).unwrap();
    let store = open_at(restored.path(), &clock);
    assert!(store.open_report().index_recreated);
    assert_eq!(store.open_report().from_version, LATEST_VERSION);
    assert_eq!(user_data(&store), before);
    drop(tmp);
}

#[test]
fn a_backup_sees_writes_from_another_connection() {
    let (tmp, clock, store) = fresh();
    let other = open_at(tmp.path(), &clock);
    other
        .save_draft("x", "python", "from the other connection")
        .unwrap();
    let backup = store.daily_backup().unwrap().unwrap();
    let restored = TempDir::new().unwrap();
    fs::copy(&backup, restored.path().join("morecode.db")).unwrap();
    let store = open_at(restored.path(), &clock);
    assert_eq!(
        store.draft("x", "python").unwrap().unwrap().code,
        "from the other connection"
    );
}

#[test]
fn problems_are_listed_by_pack_then_position() {
    let (_tmp, _clock, store) = fresh();
    let at = |pack: &str, position: u32, slug: &str| IndexProblem {
        pack: pack.into(),
        position,
        ..problem(slug, slug, Difficulty::Easy, &[slug])
    };
    store
        .replace_index(&[
            at("b-pack", 0, "z"),
            at("a-pack", 2, "a"),
            at("a-pack", 0, "c"),
            at("a-pack", 1, "b"),
        ])
        .unwrap();
    let got: Vec<_> = store
        .problems()
        .unwrap()
        .into_iter()
        .map(|p| (p.pack, p.position, p.slug.clone(), p.topics == [p.slug]))
        .collect();
    assert_eq!(
        got,
        [
            ("a-pack".to_owned(), 0, "c".to_owned(), true),
            ("a-pack".to_owned(), 1, "b".to_owned(), true),
            ("a-pack".to_owned(), 2, "a".to_owned(), true),
            ("b-pack".to_owned(), 0, "z".to_owned(), true),
        ]
    );
    assert_eq!(store.problem("a").unwrap().unwrap().position, 2);
}

#[test]
fn a_submission_can_record_why_no_case_ran() {
    let (_tmp, _clock, store) = fresh();
    let id = store
        .insert_submission(
            &NewSubmission {
                verdict: "compile_error".into(),
                passed: 0,
                total: 0,
                error: Some("SyntaxError: invalid syntax (line 2)".into()),
                ..submission("a", "compile_error")
            },
            &[],
        )
        .unwrap();
    let got = store.submission(id).unwrap().unwrap();
    assert_eq!(
        got.error.as_deref(),
        Some("SyntaxError: invalid syntax (line 2)")
    );
    assert_eq!(store.submission_cases(id).unwrap(), vec![]);
}

#[test]
fn a_backup_finishes_while_another_connection_keeps_writing() {
    let (tmp, clock, store) = fresh();
    // About 4 MB: far more pages than one small backup step copies.
    let big = "x".repeat(64 * 1024);
    for i in 0..64 {
        store.save_draft(&format!("p{i}"), "python", &big).unwrap();
    }
    let stop = Arc::new(AtomicBool::new(false));
    let (wrote, writing) = mpsc::channel();
    let writer = {
        let (stop, root, clock) = (stop.clone(), tmp.path().to_owned(), clock.clone());
        thread::spawn(move || {
            let other = open_at(&root, &clock);
            let mut writes = 0u64;
            while !stop.load(Ordering::Relaxed) {
                other.set_setting("tick", &writes.to_string()).unwrap();
                writes += 1;
                let _ = wrote.send(());
                thread::sleep(Duration::from_millis(2));
            }
        })
    };
    // The backup starts once the writer is at work: a busy machine can take longer to start it
    // than the whole backup takes.
    writing.recv().expect("the writer wrote");
    let (done, finished) = mpsc::channel();
    thread::spawn(move || {
        let _ = done.send(store.daily_backup());
    });
    // Not a speed bound: a backup that every write restarts never ends.
    let result = finished.recv_timeout(Duration::from_secs(60));
    stop.store(true, Ordering::Relaxed);
    writer.join().unwrap();
    let backup = result
        .expect("the backup finished while the other connection wrote")
        .unwrap()
        .unwrap();
    let copy = Connection::open(&backup).unwrap();
    let drafts: i64 = copy
        .query_row("SELECT count(*) FROM drafts", [], |row| row.get(0))
        .unwrap();
    assert_eq!(drafts, 64);
}

#[test]
fn control_characters_round_trip() {
    let (_tmp, _clock, store) = fresh();
    let odd = "a\0b\nc\r\n\td\u{1b}[31m\u{7f}\u{85}\u{2028}\u{10ffff}";
    let id = store
        .insert_submission(
            &NewSubmission {
                code: odd.into(),
                ..submission(odd, odd)
            },
            &[CaseResult {
                name: odd.into(),
                stderr: Some(odd.into()),
                ..CaseResult::default()
            }],
        )
        .unwrap();
    let got = store.submission(id).unwrap().unwrap();
    assert_eq!((got.slug.as_str(), got.code.as_str()), (odd, odd));
    let cases = store.submission_cases(id).unwrap();
    assert_eq!(cases[0].stderr.as_deref(), Some(odd));
}

/// Any text: every `char`, newlines, NUL and other control characters included. (`any::<String>()`
/// never yields a control character.)
fn text() -> impl Strategy<Value = String> {
    proptest::collection::vec(any::<char>(), 0..64).prop_map(String::from_iter)
}

fn new_submission() -> impl Strategy<Value = NewSubmission> {
    let mode = prop_oneof![Just(Mode::Run), Just(Mode::Submit)];
    let small = 0u64..=i64::MAX as u64;
    (
        (text(), "[a-z]{1,8}", mode, text(), text()),
        (
            any::<u32>(),
            any::<u32>(),
            proptest::option::of(small.clone()),
            proptest::option::of(small),
            proptest::option::of(
                proptest::num::f64::POSITIVE
                    | proptest::num::f64::NORMAL
                    | proptest::num::f64::SUBNORMAL
                    | proptest::num::f64::ZERO,
            ),
            proptest::option::of(text()),
        ),
    )
        .prop_map(
            |(
                (slug, language, mode, code, verdict),
                (passed, total, runtime_ns, memory_kb, ref_ratio, error),
            )| {
                NewSubmission {
                    slug,
                    language,
                    mode,
                    code,
                    verdict,
                    passed,
                    total,
                    runtime_ns,
                    memory_kb,
                    ref_ratio,
                    error,
                    elapsed_seconds: None,
                }
            },
        )
}

fn case_result() -> impl Strategy<Value = CaseResult> {
    let small = 0u64..=i64::MAX as u64;
    let maybe_text = || proptest::option::of(text());
    (
        text(),
        text(),
        proptest::option::of(small.clone()),
        proptest::option::of(small),
        (
            maybe_text(),
            maybe_text(),
            maybe_text(),
            maybe_text(),
            maybe_text(),
        ),
    )
        .prop_map(
            |(name, verdict, time_ns, memory_kb, (input, expected, output, stderr, message))| {
                CaseResult {
                    name,
                    verdict,
                    time_ns,
                    memory_kb,
                    input,
                    expected,
                    output,
                    stderr,
                    message,
                }
            },
        )
}

proptest! {
    #![proptest_config(deep::cases(64))]

    #[test]
    fn any_sequence_of_submissions_reads_back_in_order_with_the_same_values(
        inserts in proptest::collection::vec(
            (new_submission(), proptest::collection::vec(case_result(), 0..4), 0i64..DAY_MS),
            0..12,
        )
    ) {
        let (tmp, clock, store) = fresh();
        let mut expected = Vec::new();
        for (new, cases, step) in &inserts {
            clock.advance(*step);
            let id = store.insert_submission(new, cases).unwrap();
            expected.push((id, clock_now(&clock), new.clone(), cases.clone()));
        }
        // Read back through a new connection: what is on disk, not what is cached.
        drop(store);
        let store = open_at(tmp.path(), &clock);
        let mut got = store.submissions(None, None).unwrap();
        got.reverse();
        prop_assert_eq!(got.len(), expected.len());
        for (row, (id, at, new, cases)) in got.iter().zip(&expected) {
            prop_assert_eq!(row.id, *id);
            prop_assert_eq!(row.created_at, *at);
            prop_assert_eq!(&row.slug, &new.slug);
            prop_assert_eq!(&row.language, &new.language);
            prop_assert_eq!(row.mode, new.mode);
            prop_assert_eq!(&row.code, &new.code);
            prop_assert_eq!(&row.verdict, &new.verdict);
            prop_assert_eq!(row.passed, new.passed);
            prop_assert_eq!(row.total, new.total);
            prop_assert_eq!(row.runtime_ns, new.runtime_ns);
            prop_assert_eq!(row.memory_kb, new.memory_kb);
            prop_assert_eq!(row.ref_ratio.map(f64::to_bits), new.ref_ratio.map(f64::to_bits));
            prop_assert_eq!(&row.error, &new.error);
            prop_assert_eq!(&store.submission_cases(*id).unwrap(), cases);
            prop_assert_eq!(store.submission(*id).unwrap(), Some(row.clone()));
        }
        prop_assert!(got.windows(2).all(|w| w[0].id < w[1].id));
    }

    #[test]
    fn any_title_search_text_is_safe(query in text()) {
        let (_tmp, _clock, store) = fresh();
        store.replace_index(&[problem("two-sum", "Two Sum", Difficulty::Easy, &[])]).unwrap();
        store.search_titles(&query).unwrap();
    }
}

fn clock_now(clock: &ManualClock) -> i64 {
    use morecode_core::store::Clock;
    clock.now_ms()
}

#[test]
fn ratios_keep_every_bit_across_a_reopen() {
    let (tmp, clock, store) = fresh();
    let ratios = [0.0, f64::MIN_POSITIVE, 5e-324, 1e308, 1.5, 3.0];
    for ratio in ratios {
        store
            .insert_submission(
                &NewSubmission {
                    ref_ratio: Some(ratio),
                    ..submission("a", "accepted")
                },
                &[],
            )
            .unwrap();
    }
    drop(store);
    let store = open_at(tmp.path(), &clock);
    let got: Vec<u64> = store
        .submissions(None, None)
        .unwrap()
        .iter()
        .rev()
        .map(|s| s.ref_ratio.unwrap().to_bits())
        .collect();
    assert_eq!(got, ratios.map(f64::to_bits));
}

#[test]
fn negative_zero_reads_back_as_zero() {
    let (_tmp, _clock, store) = fresh();
    let id = store
        .insert_submission(
            &NewSubmission {
                ref_ratio: Some(-0.0),
                ..submission("a", "accepted")
            },
            &[],
        )
        .unwrap();
    let ratio = store.submission(id).unwrap().unwrap().ref_ratio.unwrap();
    assert_eq!(ratio.to_bits(), 0.0f64.to_bits());
}
