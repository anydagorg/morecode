//! Backing up the user data and putting it back.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use morecode_core::store::{
    DataDir, Date, DateChoice, LATEST_VERSION, ManualClock, Mode, NewSubmission, Store, StoreError,
};
use rusqlite::{Connection, params};
use tempfile::TempDir;

/// The migrations, in order, for building a backup at an older schema version.
const MIGRATIONS: &[&str] = &[
    include_str!("../src/store/migrations/0001_user_tables.sql"),
    include_str!("../src/store/migrations/0002_case_message.sql"),
    include_str!("../src/store/migrations/0003_sets.sql"),
    include_str!("../src/store/migrations/0004_solve_times.sql"),
    include_str!("../src/store/migrations/0005_reviews.sql"),
    include_str!("../src/store/migrations/0006_lesson_reads.sql"),
    include_str!("../src/store/migrations/0007_quiz_attempts.sql"),
    include_str!("../src/store/migrations/0008_cards.sql"),
    include_str!("../src/store/migrations/0009_section_card_sessions.sql"),
    include_str!("../src/store/migrations/0010_part_card_sessions.sql"),
];

fn fresh() -> (TempDir, Store) {
    let tmp = TempDir::new().unwrap();
    let clock = Arc::new(ManualClock::at(Date::new(2026, 12, 15).unwrap()));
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

/// Everything a person would notice, as text: two equal ones mean the same data.
fn data(store: &Store) -> String {
    let submissions: Vec<_> = store
        .submissions(None, None)
        .unwrap()
        .into_iter()
        .map(|s| (s.id, s.slug, s.verdict))
        .collect();
    let drafts = ["two-sum", "valid-anagram"]
        .map(|slug| store.draft(slug, "python").unwrap().map(|draft| draft.code));
    let sets = sets_of(store);
    format!(
        "{submissions:?}\n{drafts:?}\n{:?}\n{sets:?}\n{:?}\n{:?}\n{:?}\n{:?}\n{:?}\n{:?}",
        store.starred().unwrap(),
        store.settings().unwrap(),
        store.review_history("two-sum").unwrap().dates,
        store.lesson_reads().unwrap(),
        cards_of(store),
        store.quiz_records().unwrap(),
        (1..=4)
            .map(|id| store.card_session(id).unwrap())
            .collect::<Vec<_>>(),
    )
}

/// An answer to a card as values: its session, whether it was right, and when.
type AnswerValues = (i64, bool, i64);

/// Every card answered, by card, as values: the store keeps them in a session each.
fn cards_of(store: &Store) -> Vec<(String, Vec<AnswerValues>)> {
    let mut cards: Vec<_> = store
        .card_answers()
        .unwrap()
        .into_iter()
        .map(|(card, answers)| {
            let answers = answers
                .into_iter()
                .map(|answer| (answer.session, answer.right, answer.when.at))
                .collect();
            (card, answers)
        })
        .collect();
    cards.sort();
    cards
}

/// The legacy `sets` and `set_items` rows, read directly: a backup and a restore still carry them.
fn sets_of(store: &Store) -> Vec<(String, Vec<String>)> {
    let conn = Connection::open(store.data_dir().db_path()).unwrap();
    let mut sets = conn
        .prepare("SELECT id, title FROM sets ORDER BY id")
        .unwrap();
    let rows: Vec<(i64, String)> = sets
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap();
    rows.into_iter()
        .map(|(id, title)| {
            let mut items = conn
                .prepare("SELECT slug FROM set_items WHERE set_id = ?1 ORDER BY position")
                .unwrap();
            let slugs = items
                .query_map([id], |row| row.get(0))
                .unwrap()
                .collect::<rusqlite::Result<_>>()
                .unwrap();
            (title, slugs)
        })
        .collect()
}

/// A legacy custom set row, as 0.4 kept it.
fn insert_set(store: &Store, title: &str, slugs: &[&str]) {
    let conn = Connection::open(store.data_dir().db_path()).unwrap();
    conn.execute(
        "INSERT INTO sets (title, description, created_at) VALUES (?1, '', 0)",
        [title],
    )
    .unwrap();
    let id = conn.last_insert_rowid();
    for (position, slug) in slugs.iter().enumerate() {
        conn.execute(
            "INSERT INTO set_items (set_id, slug, position) VALUES (?1, ?2, ?3)",
            params![id, slug, position as i64],
        )
        .unwrap();
    }
}

fn fill(store: &Store) {
    store
        .record_submission(&submission("two-sum", "accepted"), &[], true)
        .unwrap();
    store
        .save_draft("two-sum", "python", "first draft")
        .unwrap();
    store.set_starred("two-sum", true).unwrap();
    insert_set(store, "Mine", &["two-sum"]);
    store.set_setting("theme", "\"paper\"").unwrap();
    store
        .set_review_date("two-sum", DateChoice::Day(Date::new(2027, 1, 1).unwrap()))
        .unwrap();
    store.mark_lesson_read("big-o").unwrap();
    // A page that is in no pack keeps its mark too.
    store.mark_lesson_read("a-page-that-left").unwrap();
    let cards = ["caching-1".to_owned(), "caching-2".to_owned()];
    let session = store
        .start_card_session("system-design", Some("caching"), None, true, &cards)
        .unwrap();
    store
        .answer_card(session.id, "caching-1", false, |_, _| true)
        .unwrap();
    // A session of every due card of the section, which names no topic (S9).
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
        .answer_card(section.id, "caching-1", true, |_, _| true)
        .unwrap();
    // A session of one part of a deck (P5).
    store
        .start_card_session(
            "system-design",
            Some("caching"),
            Some("cache-eviction"),
            false,
            &["caching-2".to_owned()],
        )
        .unwrap();
    store
        .record_quiz_attempt("choosing-a-cache", &[0, 1, 0], 2, 3)
        .unwrap();
}

fn change(store: &Store) {
    store
        .record_submission(&submission("valid-anagram", "wrong_answer"), &[], false)
        .unwrap();
    store
        .save_draft("two-sum", "python", "second draft")
        .unwrap();
    store
        .save_draft("valid-anagram", "python", "other")
        .unwrap();
    store.set_starred("two-sum", false).unwrap();
    insert_set(store, "Another", &[]);
    store.set_setting("theme", "\"paper-dark\"").unwrap();
    store.set_review_date("two-sum", DateChoice::Never).unwrap();
    store.unmark_lesson_read("big-o").unwrap();
    store.mark_lesson_read("hashing").unwrap();
    store
        .answer_card(1, "caching-1", true, |_, _| true)
        .unwrap();
    store
        .record_quiz_attempt("choosing-a-cache", &[0, 1, 2], 3, 3)
        .unwrap();
}

fn no_partials(root: &Path) {
    let left: Vec<_> = fs::read_dir(root.join("backups"))
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .filter(|name| name.contains(".partial"))
        .collect();
    assert_eq!(left, Vec::<String>::new());
}

#[test]
fn a_restore_puts_everything_back_and_keeps_what_was_there() {
    let (tmp, store) = fresh();
    fill(&store);
    let at_backup = data(&store);
    let backup = store.backup_bytes().unwrap();
    change(&store);
    let changed = data(&store);
    assert_ne!(changed, at_backup);

    let restored = store.restore_backup(&backup).unwrap();
    assert_eq!(data(&store), at_backup);
    assert_eq!(restored.from_version, LATEST_VERSION);
    assert_eq!(restored.rows["submissions"], 1);
    assert_eq!(restored.rows["drafts"], 1);
    assert_eq!(restored.rows["lesson_reads"], 2);
    assert_eq!(restored.rows["card_sessions"], 3);
    assert_eq!(restored.rows["card_answers"], 2);
    assert_eq!(restored.rows["quiz_attempts"], 1);
    assert!(
        restored
            .before_restore
            .file_name()
            .unwrap()
            .to_str()
            .unwrap()
            .starts_with("morecode-before-restore-2026-12-15-"),
        "{:?}",
        restored.before_restore
    );

    // The copy taken before holds the changes.
    let before = TempDir::new().unwrap();
    fs::copy(&restored.before_restore, before.path().join("morecode.db")).unwrap();
    let before = Store::open(DataDir::new(before.path())).unwrap();
    assert_eq!(data(&before), changed);

    // Ids are never reused: the next one is past the backup's, as it would have been.
    let (next, _) = store
        .record_submission(&submission("two-sum", "accepted"), &[], true)
        .unwrap();
    assert_eq!(next, 2);
    no_partials(tmp.path());
}

#[test]
fn other_connections_see_the_restore_at_once() {
    let (tmp, store) = fresh();
    fill(&store);
    let backup = store.backup_bytes().unwrap();
    let other = Store::open(DataDir::new(tmp.path())).unwrap();
    change(&other);
    store.restore_backup(&backup).unwrap();
    assert_eq!(data(&other), data(&store));
    // The index the packs filled is still there.
    assert!(other.problems().is_ok());
}

#[test]
fn a_daily_copy_and_a_whole_database_restore() {
    let (tmp, store) = fresh();
    fill(&store);
    let expected = data(&store);
    let daily = store.daily_backup().unwrap().unwrap();
    let whole = TempDir::new().unwrap();
    {
        let copy = Store::open(DataDir::new(whole.path())).unwrap();
        copy.restore_backup(&store.backup_bytes().unwrap()).unwrap();
    }
    // A morecode.db as it is on disk, in WAL mode and with its index tables.
    let whole_bytes = {
        let conn = Connection::open(whole.path().join("morecode.db")).unwrap();
        conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE)")
            .unwrap();
        drop(conn);
        fs::read(whole.path().join("morecode.db")).unwrap()
    };

    change(&store);
    store.restore_backup(&fs::read(&daily).unwrap()).unwrap();
    assert_eq!(data(&store), expected);
    change(&store);
    store.restore_backup(&whole_bytes).unwrap();
    assert_eq!(data(&store), expected);
    no_partials(tmp.path());
}

fn old_backup(version: usize) -> Vec<u8> {
    let tmp = TempDir::new().unwrap();
    let path = tmp.path().join("old.db");
    let conn = Connection::open(&path).unwrap();
    for sql in &MIGRATIONS[..version] {
        conn.execute_batch(sql).unwrap();
    }
    conn.pragma_update(None, "user_version", version as i64)
        .unwrap();
    conn.execute(
        "INSERT INTO submissions (slug, language, mode, code, verdict, passed, total, created_at)
         VALUES ('two-sum', 'python', 'submit', 'old code', 'accepted', 4, 4, 1)",
        [],
    )
    .unwrap();
    conn.execute(
        "INSERT INTO drafts (slug, language, code, updated_at) VALUES ('two-sum', 'python', 'old draft', 1)",
        [],
    )
    .unwrap();
    drop(conn);
    fs::read(path).unwrap()
}

#[test]
fn an_older_backup_is_migrated() {
    for version in 1..LATEST_VERSION as usize {
        let (_tmp, store) = fresh();
        change(&store);
        let restored = store.restore_backup(&old_backup(version)).unwrap();
        assert_eq!(restored.from_version, version as i64);
        let submissions = store.submissions(None, None).unwrap();
        assert_eq!(submissions.len(), 1, "from version {version}");
        assert_eq!(submissions[0].code, "old code");
        assert_eq!(
            store.draft("two-sum", "python").unwrap().unwrap().code,
            "old draft"
        );
        assert!(store.starred().unwrap().is_empty());
    }
}

fn refused(store: &Store, bytes: &[u8]) -> StoreError {
    let before = data(store);
    let error = store.restore_backup(bytes).unwrap_err();
    assert_eq!(data(store), before, "nothing changed after {error}");
    error
}

#[test]
fn a_newer_backup_is_refused() {
    let (tmp, store) = fresh();
    fill(&store);
    let path = tmp.path().join("newer.db");
    fs::write(&path, store.backup_bytes().unwrap()).unwrap();
    Connection::open(&path)
        .unwrap()
        .pragma_update(None, "user_version", LATEST_VERSION + 1)
        .unwrap();
    change(&store);
    let error = refused(&store, &fs::read(&path).unwrap());
    assert!(
        matches!(error, StoreError::BackupTooNew { found, supported }
            if found == LATEST_VERSION + 1 && supported == LATEST_VERSION),
        "{error:?}"
    );
}

#[test]
fn what_is_not_a_backup_is_refused() {
    let (tmp, store) = fresh();
    fill(&store);
    let good = store.backup_bytes().unwrap();
    change(&store);

    let foreign = {
        let path = tmp.path().join("foreign.db");
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("CREATE TABLE notes (text TEXT)")
            .unwrap();
        drop(conn);
        fs::read(path).unwrap()
    };
    let numbered_foreign = {
        let path = tmp.path().join("numbered.db");
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("CREATE TABLE notes (text TEXT); PRAGMA user_version = 3")
            .unwrap();
        drop(conn);
        fs::read(path).unwrap()
    };
    let other_columns = {
        let path = tmp.path().join("columns.db");
        fs::write(&path, &good).unwrap();
        let conn = Connection::open(&path).unwrap();
        conn.execute_batch("ALTER TABLE settings ADD COLUMN extra TEXT")
            .unwrap();
        drop(conn);
        fs::read(path).unwrap()
    };
    let mut damaged = good.clone();
    for byte in &mut damaged[4096..] {
        *byte = 0xA5;
    }
    let cases: [(&str, Vec<u8>); 7] = [
        ("empty", Vec::new()),
        (
            "random bytes",
            (0..5000u32).map(|n| (n * 7919 % 251) as u8).collect(),
        ),
        ("truncated", good[..good.len() / 2].to_vec()),
        ("damaged", damaged),
        ("another program's database", foreign),
        ("a numbered database of another program", numbered_foreign),
        ("other columns", other_columns),
    ];
    for (what, bytes) in cases {
        let error = refused(&store, &bytes);
        assert!(
            matches!(error, StoreError::NotABackup { .. }),
            "{what}: {error:?}"
        );
    }
    no_partials(tmp.path());
}

#[test]
fn a_row_that_refers_to_nothing_rolls_the_whole_restore_back() {
    let (tmp, store) = fresh();
    fill(&store);
    let path = tmp.path().join("broken.db");
    fs::write(&path, store.backup_bytes().unwrap()).unwrap();
    {
        let conn = Connection::open(&path).unwrap();
        conn.pragma_update(None, "foreign_keys", false).unwrap();
        conn.execute(
            "INSERT INTO submission_cases (submission, case_index, name, verdict)
             VALUES (999, 0, 'case 1', 'accepted')",
            [],
        )
        .unwrap();
    }
    change(&store);
    let copies = |root: &Path| fs::read_dir(root.join("backups")).unwrap().count();
    let before = copies(tmp.path());
    let error = refused(&store, &fs::read(&path).unwrap());
    assert!(matches!(error, StoreError::NotABackup { .. }), "{error:?}");
    assert_eq!(
        copies(tmp.path()),
        before,
        "no copy is left of a restore that failed"
    );
}

/// A backup from before a section's sessions (version 8) keeps its deck's sessions and answers,
/// with their ids, and a session of the section can be started after it.
#[test]
fn a_backup_from_before_section_sessions_keeps_its_card_sessions() {
    let (tmp, store) = fresh();
    let path = tmp.path().join("v8.db");
    let conn = Connection::open(&path).unwrap();
    for sql in &MIGRATIONS[..8] {
        conn.execute_batch(sql).unwrap();
    }
    conn.pragma_update(None, "user_version", 8).unwrap();
    conn.execute_batch(
        "INSERT INTO card_sessions (id, subject, topic, every_card, cards, started_at) VALUES
             (4, 'system-design', 'caching', 1, '[\"lru\"]', 10);
         INSERT INTO card_answers (id, session, card, right, at) VALUES (7, 4, 'lru', 1, 11);",
    )
    .unwrap();
    drop(conn);
    let restored = store.restore_backup(&fs::read(&path).unwrap()).unwrap();
    assert_eq!(restored.from_version, 8);
    let session = store.card_session(4).unwrap().unwrap();
    assert_eq!(session.topic.as_deref(), Some("caching"));
    assert_eq!(session.cards, ["lru"]);
    assert_eq!(store.card_session_answers(4).unwrap().len(), 1);
    let section = store
        .start_card_session("system-design", None, None, false, &["lru".to_owned()])
        .unwrap();
    assert_eq!(section.id, 5);
    assert_eq!(store.card_session(5).unwrap().unwrap().topic, None);
}
