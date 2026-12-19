//! Clearing all progress, with a backup taken first.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use morecode_core::store::{
    CaseOrigin, CaseResult, DataDir, Date, DateChoice, Happened, KEPT_ON_RESET, ManualClock, Mode,
    NewCustomCase, NewSubmission, Store,
};
use proptest::prelude::*;
use rusqlite::Connection;
use tempfile::TempDir;

fn fresh() -> (TempDir, Store) {
    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 16).unwrap()));
    let store = Store::open_with_clock(DataDir::new(tmp.path()), clock).unwrap();
    (tmp, store)
}

fn submission(slug: &str, verdict: &str) -> NewSubmission {
    NewSubmission {
        slug: slug.into(),
        language: "python".into(),
        mode: Mode::Submit,
        code: "def f():\n    return 1\n".into(),
        verdict: verdict.into(),
        passed: 4,
        total: 4,
        runtime_ns: Some(1_250_000),
        memory_kb: Some(9_216),
        ref_ratio: Some(1.5),
        error: None,
        elapsed_seconds: Some(600),
    }
}

/// Every kind of progress there is, and the things a reset keeps.
fn fill(store: &Store) {
    let case = CaseResult {
        name: "pack:1".into(),
        verdict: "accepted".into(),
        time_ns: Some(1_000),
        memory_kb: Some(512),
        input: None,
        expected: None,
        output: None,
        stderr: None,
        message: None,
    };
    let (id, _) = store
        .record_submission(&submission("two-sum", "accepted"), &[case], true)
        .unwrap();
    store
        .record_submission(&submission("valid-anagram", "wrong_answer"), &[], false)
        .unwrap();
    store.save_draft("two-sum", "python", "a draft").unwrap();
    store.set_starred("two-sum", true).unwrap();
    store
        .add_custom_case(&NewCustomCase {
            slug: "two-sum".into(),
            input: "[[1, 2], 3]".into(),
            expected: Some("[0, 1]".into()),
            origin: CaseOrigin::Kept,
            source_submission: Some(id),
        })
        .unwrap();
    store
        .set_review_date("two-sum", DateChoice::Day(Date::new(2027, 1, 1).unwrap()))
        .unwrap();
    store.note_opened("two-sum", Happened::Hint, None).unwrap();
    store.mark_lesson_read("big-o").unwrap();
    let session = store
        .start_card_session(
            "system-design",
            Some("caching"),
            Some("cache-eviction"),
            false,
            &["caching-1".to_owned()],
        )
        .unwrap();
    store
        .answer_card(session.id, "caching-1", true, |_, _| true)
        .unwrap();
    // A session of every due card of the section names no topic (S9).
    let section = store
        .start_card_session(
            "system-design",
            None,
            None,
            false,
            &["caching-1".to_owned()],
        )
        .unwrap();
    store
        .answer_card(section.id, "caching-1", false, |_, _| true)
        .unwrap();
    store
        .record_quiz_attempt("choosing-a-cache", &[0, 1], 1, 2)
        .unwrap();
    // Code that was never run goes to `not_run` when the next draft replaces it.
    store
        .save_draft_keeping("valid-anagram", "python", "never run", "starter")
        .unwrap();
    store
        .save_draft_keeping("valid-anagram", "python", "newer", "starter")
        .unwrap();
    // What a reset keeps.
    store.set_setting("theme", "\"paper\"").unwrap();
    // A list of your own from 0.4: nothing makes one any more, but the table stays.
    let conn = Connection::open(store.data_dir().db_path()).unwrap();
    conn.execute(
        "INSERT INTO sets (title, description, created_at) VALUES ('Mine', '', 0)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO set_items (set_id, slug, position) VALUES (last_insert_rowid(), 'two-sum', 0)",
        [],
    )
    .unwrap();
}

/// The lists of your own, with their problems, read from the table they stay in.
fn own_sets(store: &Store) -> Vec<(String, Vec<String>)> {
    let conn = Connection::open(store.data_dir().db_path()).unwrap();
    let mut stmt = conn
        .prepare(
            "SELECT s.title, i.slug FROM sets s JOIN set_items i ON i.set_id = s.id \
             ORDER BY s.id, i.position",
        )
        .unwrap();
    let mut out: Vec<(String, Vec<String>)> = Vec::new();
    for row in stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .unwrap()
    {
        let (title, slug) = row.unwrap();
        match out.last_mut() {
            Some((last, slugs)) if *last == title => slugs.push(slug),
            _ => out.push((title, vec![slug])),
        }
    }
    out
}

/// What a person would notice, as text: two equal ones mean the same data.
fn data(store: &Store) -> String {
    let submissions: Vec<_> = store
        .submissions(None, None)
        .unwrap()
        .into_iter()
        .map(|s| (s.id, s.slug, s.verdict, s.code))
        .collect();
    let drafts = ["two-sum", "valid-anagram"]
        .map(|slug| store.draft(slug, "python").unwrap().map(|draft| draft.code));
    let cases = store.custom_cases("two-sum").unwrap();
    let not_run: Vec<_> = store
        .not_run_of(None, None)
        .unwrap()
        .into_iter()
        .map(|n| (n.slug, n.code))
        .collect();
    let sets = own_sets(store);
    format!(
        "{submissions:?}\n{drafts:?}\n{cases:?}\n{not_run:?}\n{sets:?}\n{:?}\n{:?}\n{:?}\n{:?}\n{:?}\n{:?}\n{:?}",
        store.all_progress().unwrap(),
        store.starred().unwrap(),
        store.settings().unwrap(),
        store.review_history("two-sum").unwrap(),
        store.lesson_reads().unwrap(),
        store.card_answers().unwrap().len(),
        store.quiz_records().unwrap(),
    )
}

/// The rows of every table of `morecode.db`, by name, read by another connection.
fn rows(root: &Path) -> Vec<(String, i64)> {
    let conn = Connection::open(root.join("morecode.db")).unwrap();
    let names: Vec<String> = conn
        .prepare(
            "SELECT name FROM sqlite_schema WHERE type = 'table' \
             AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name",
        )
        .unwrap()
        .query_map([], |row| row.get(0))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap();
    names
        .into_iter()
        .filter(|name| {
            !name.starts_with("problems")
                && !name.starts_with("wiki")
                && name != "index_meta"
                && name != "problem_topics"
        })
        .map(|name| {
            let count = conn
                .query_row(&format!("SELECT count(*) FROM \"{name}\""), [], |r| {
                    r.get(0)
                })
                .unwrap();
            (name, count)
        })
        .collect()
}

/// Every user table there is, and whether a reset keeps it. A table added by a migration fails
/// this test until someone decides here what a reset does with it (and names it in
/// `KEPT_ON_RESET` if it is kept), and fills it in [`fill`], so the test below sees it cleared.
const DECIDED: &[(&str, bool)] = &[
    ("attempt_events", false),
    ("card_answers", false),
    ("card_sessions", false),
    ("custom_cases", false),
    ("drafts", false),
    ("lesson_reads", false),
    ("not_run", false),
    ("progress", false),
    ("quiz_attempts", false),
    ("review_dates", false),
    ("set_items", true),
    ("sets", true),
    ("settings", true),
    ("submission_cases", false),
    ("submissions", false),
];

#[test]
fn every_user_table_is_decided_and_filled() {
    let (tmp, store) = fresh();
    fill(&store);
    let found: Vec<(String, i64)> = rows(tmp.path());
    let names: Vec<&str> = found.iter().map(|(name, _)| name.as_str()).collect();
    let decided: Vec<&str> = DECIDED.iter().map(|(name, _)| *name).collect();
    assert_eq!(
        names, decided,
        "a user table nobody decided about, or one gone"
    );
    for (name, kept) in DECIDED {
        assert_eq!(KEPT_ON_RESET.contains(name), *kept, "{name}");
    }
    for (name, count) in found {
        assert!(count > 0, "`fill` leaves {name} empty");
    }
}

#[test]
fn a_reset_clears_all_progress_keeps_the_settings_and_a_restore_brings_it_back() {
    let (tmp, store) = fresh();
    fill(&store);
    let before = data(&store);
    assert!(rows(tmp.path()).iter().all(|(_, count)| *count > 0));

    let reset = store.reset_progress().unwrap();
    assert!(
        reset
            .before_reset
            .file_name()
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("morecode-before-reset-2026-12-16-"),
        "{:?}",
        reset.before_reset
    );
    assert!(reset.before_reset.exists());
    assert_eq!(reset.cleared["submissions"], 2);
    assert_eq!(reset.cleared["drafts"], 2);
    assert_eq!(reset.cleared["lesson_reads"], 1);
    assert_eq!(reset.cleared["card_sessions"], 2);
    assert_eq!(reset.cleared["card_answers"], 2);
    assert_eq!(reset.cleared["quiz_attempts"], 1);
    assert!(!reset.cleared.contains_key("settings"));

    // Every table is empty but the ones kept, and those keep what they had.
    for (table, count) in rows(tmp.path()) {
        let kept = KEPT_ON_RESET.contains(&table.as_str());
        assert_eq!(count > 0, kept, "{table}: {count} rows");
    }
    assert_eq!(store.starred().unwrap(), Vec::<String>::new());
    assert!(store.all_progress().unwrap().is_empty());
    assert!(store.submissions(None, None).unwrap().is_empty());
    assert!(store.draft("two-sum", "python").unwrap().is_none());
    assert!(store.not_run_of(None, None).unwrap().is_empty());
    assert!(store.custom_cases("two-sum").unwrap().is_empty());
    assert!(store.lesson_reads().unwrap().is_empty());
    assert!(store.card_answers().unwrap().is_empty());
    assert!(store.quiz_records().unwrap().is_empty());
    assert!(store.review_history("two-sum").unwrap().dates.is_empty());
    assert_eq!(
        store.settings().unwrap(),
        vec![("theme".to_owned(), "\"paper\"".to_owned())]
    );
    assert_eq!(own_sets(&store).len(), 1);

    // The copy it took is a backup: restoring it brings everything back.
    let bytes = fs::read(&reset.before_reset).unwrap();
    store.restore_backup(&bytes).unwrap();
    assert_eq!(data(&store), before);
}

#[test]
fn ids_are_not_reused_after_a_reset() {
    let (_tmp, store) = fresh();
    fill(&store);
    store.reset_progress().unwrap();
    let (next, _) = store
        .record_submission(&submission("two-sum", "accepted"), &[], true)
        .unwrap();
    assert_eq!(next, 3);
}

#[test]
fn a_reset_of_nothing_still_takes_the_copy_and_clears_nothing() {
    let (_tmp, store) = fresh();
    let reset = store.reset_progress().unwrap();
    assert!(reset.cleared.values().all(|&n| n == 0), "{reset:?}");
    assert!(reset.before_reset.exists());
    // Twice in the same second: the second copy has a name of its own.
    let again = store.reset_progress().unwrap();
    assert_ne!(again.before_reset, reset.before_reset);
}

#[derive(Debug, Clone)]
enum Op {
    Submit(bool),
    Draft(u8),
    Star(bool),
    Read(u8),
    Quiz(u32),
    Hint,
    Date(u8),
}

fn ops() -> impl Strategy<Value = Vec<Op>> {
    proptest::collection::vec(
        prop_oneof![
            any::<bool>().prop_map(Op::Submit),
            (0u8..3).prop_map(Op::Draft),
            any::<bool>().prop_map(Op::Star),
            (0u8..3).prop_map(Op::Read),
            (0u32..=3).prop_map(Op::Quiz),
            Just(Op::Hint),
            (0u8..30).prop_map(Op::Date),
        ],
        0..14,
    )
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(24))]

    /// Whatever was done, a reset leaves no progress, and restoring its copy leaves the data as
    /// it was.
    #[test]
    fn a_reset_then_a_restore_of_its_copy_is_no_change(ops in ops()) {
        let (_tmp, store) = fresh();
        store.set_setting("theme", "\"paper\"").unwrap();
        for op in &ops {
            match op {
                Op::Submit(ok) => {
                    let verdict = if *ok { "accepted" } else { "wrong_answer" };
                    store.record_submission(&submission("two-sum", verdict), &[], *ok).unwrap();
                }
                Op::Draft(n) => store.save_draft("two-sum", "python", &format!("draft {n}")).unwrap(),
                Op::Star(on) => store.set_starred("two-sum", *on).unwrap(),
                Op::Read(n) => store.mark_lesson_read(&format!("page-{n}")).map(|_| ()).unwrap(),
                Op::Quiz(score) => store.record_quiz_attempt("quiz", &[0, 1, 2], *score, 3).map(|_| ()).unwrap(),
                Op::Hint => store.note_opened("two-sum", Happened::Hint, None).unwrap(),
                Op::Date(d) => store
                    .set_review_date("two-sum", DateChoice::Day(Date::new(2027, 1, 1 + *d % 28).unwrap()))
                    .unwrap(),
            }
        }
        let before = data(&store);
        let reset = store.reset_progress().unwrap();
        prop_assert!(store.submissions(None, None).unwrap().is_empty());
        prop_assert!(store.all_progress().unwrap().is_empty());
        prop_assert!(store.lesson_reads().unwrap().is_empty());
        prop_assert!(store.quiz_records().unwrap().is_empty());
        prop_assert!(store.starred().unwrap().is_empty());
        prop_assert_eq!(
            store.settings().unwrap(),
            vec![("theme".to_owned(), "\"paper\"".to_owned())]
        );
        store.restore_backup(&fs::read(&reset.before_reset).unwrap()).unwrap();
        prop_assert_eq!(data(&store), before);
    }
}
