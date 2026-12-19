//! Forward-only, versioned migrations of the user tables.
//!
//! The version is SQLite's `user_version`. Every pending migration runs in one write transaction
//! together with the version bump, so a failure leaves the database exactly as it was. A database
//! whose version is newer than [`LATEST_VERSION`] is refused before anything touches it.
//!
//! Foreign keys are off while migrations run, so that SQLite's recipe for changing a table
//! (create the new one, copy the rows, drop the old one, rename) does not cascade the drop into
//! the rows that refer to it. Instead `PRAGMA foreign_key_check` runs after each migration, inside
//! the transaction: any row left pointing nowhere rolls the whole migration back.
//!
//! To change the user tables, append a migration: never edit or reorder a released one.

use std::path::Path;

use rusqlite::{Connection, Transaction, TransactionBehavior};

use super::error::{Result, StoreError};

pub(crate) struct Migration {
    pub(crate) version: i64,
    pub(crate) sql: &'static str,
}

pub(crate) const MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        sql: include_str!("migrations/0001_user_tables.sql"),
    },
    Migration {
        version: 2,
        sql: include_str!("migrations/0002_case_message.sql"),
    },
    Migration {
        version: 3,
        sql: include_str!("migrations/0003_sets.sql"),
    },
    Migration {
        version: 4,
        sql: include_str!("migrations/0004_solve_times.sql"),
    },
    Migration {
        version: 5,
        sql: include_str!("migrations/0005_reviews.sql"),
    },
    Migration {
        version: 6,
        sql: include_str!("migrations/0006_lesson_reads.sql"),
    },
    Migration {
        version: 7,
        sql: include_str!("migrations/0007_quiz_attempts.sql"),
    },
    Migration {
        version: 8,
        sql: include_str!("migrations/0008_cards.sql"),
    },
    Migration {
        version: 9,
        sql: include_str!("migrations/0009_section_card_sessions.sql"),
    },
    Migration {
        version: 10,
        sql: include_str!("migrations/0010_part_card_sessions.sql"),
    },
];

/// The schema version this build writes.
pub const LATEST_VERSION: i64 = MIGRATIONS.len() as i64;

pub(crate) fn user_version(conn: &Connection) -> Result<i64> {
    Ok(conn.pragma_query_value(None, "user_version", |row| row.get(0))?)
}

pub(crate) fn refuse_newer(found: i64, path: &Path) -> Result<()> {
    if found > LATEST_VERSION {
        return Err(StoreError::SchemaTooNew {
            path: path.to_owned(),
            found,
            supported: LATEST_VERSION,
        });
    }
    Ok(())
}

/// Bring the database to [`LATEST_VERSION`]; returns the version it started at.
pub(crate) fn migrate(conn: &Connection, path: &Path) -> Result<i64> {
    migrate_with(conn, path, MIGRATIONS)
}

pub(crate) fn migrate_with(
    conn: &Connection,
    path: &Path,
    migrations: &[Migration],
) -> Result<i64> {
    let latest = migrations.last().map_or(0, |last| last.version);
    let found = user_version(conn)?;
    if found == latest {
        return Ok(found);
    }
    // Only outside a transaction does this pragma take effect.
    let enforced: bool = conn.pragma_query_value(None, "foreign_keys", |row| row.get(0))?;
    conn.pragma_update(None, "foreign_keys", false)?;
    let migrated = run_pending(conn, path, migrations, latest);
    let restored = if enforced {
        conn.pragma_update(None, "foreign_keys", true)
    } else {
        Ok(())
    };
    let found = migrated?;
    restored?;
    Ok(found)
}

fn run_pending(
    conn: &Connection,
    path: &Path,
    migrations: &[Migration],
    latest: i64,
) -> Result<i64> {
    // Take the write lock, then read the version again: another process may have migrated.
    let tx = Transaction::new_unchecked(conn, TransactionBehavior::Immediate)?;
    let found = user_version(&tx)?;
    if found > latest {
        return Err(StoreError::SchemaTooNew {
            path: path.to_owned(),
            found,
            supported: latest,
        });
    }
    for migration in migrations.iter().filter(|m| m.version > found) {
        tx.execute_batch(migration.sql)?;
        check_foreign_keys(&tx, migration.version)?;
        tx.pragma_update(None, "user_version", migration.version)?;
    }
    tx.commit()?;
    Ok(found)
}

/// Fail if any row refers to a row that does not exist.
fn check_foreign_keys(conn: &Connection, version: i64) -> Result<()> {
    let mut stmt = conn.prepare("PRAGMA foreign_key_check")?;
    let broken: Vec<(String, Option<i64>, String)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect::<rusqlite::Result<_>>()?;
    let Some((table, rowid, parent)) = broken.first() else {
        return Ok(());
    };
    let row = rowid.map_or_else(|| "a row".to_owned(), |id| format!("row {id}"));
    let mut detail = format!("{row} of {table} refers to a missing {parent} row");
    if broken.len() > 1 {
        detail.push_str(&format!(", and {} more", broken.len() - 1));
    }
    Err(StoreError::ForeignKeyViolation { version, detail })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tables(conn: &Connection) -> Vec<String> {
        let mut stmt = conn
            .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name")
            .unwrap();
        stmt.query_map([], |row| row.get(0))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap()
    }

    #[test]
    fn versions_count_up_from_one() {
        for (at, migration) in MIGRATIONS.iter().enumerate() {
            assert_eq!(migration.version, at as i64 + 1);
        }
    }

    /// The statements a migration may not run: the runner owns the transaction, the version and
    /// the pragmas.
    const FORBIDDEN: &[&str] = &[
        "BEGIN",
        "COMMIT",
        "END",
        "ROLLBACK",
        "SAVEPOINT",
        "RELEASE",
        "VACUUM",
        "PRAGMA",
        "ATTACH",
        "DETACH",
    ];

    /// The words and semicolons of `sql`, upper-cased, without comments or quoted text.
    fn tokens(sql: &str) -> Vec<String> {
        let mut out = Vec::new();
        let mut chars = sql.chars().peekable();
        while let Some(c) = chars.next() {
            match c {
                '-' if chars.peek() == Some(&'-') => {
                    chars.by_ref().find(|&c| c == '\n');
                }
                '/' if chars.peek() == Some(&'*') => {
                    chars.next();
                    let mut last = ' ';
                    for c in chars.by_ref() {
                        if last == '*' && c == '/' {
                            break;
                        }
                        last = c;
                    }
                }
                '\'' | '"' | '`' => {
                    chars.by_ref().find(|&end| end == c);
                }
                '[' => {
                    chars.by_ref().find(|&end| end == ']');
                }
                ';' => out.push(";".to_owned()),
                c if c.is_ascii_alphabetic() || c == '_' => {
                    let mut word = c.to_ascii_uppercase().to_string();
                    while let Some(&next) = chars.peek() {
                        if !(next.is_ascii_alphanumeric() || next == '_') {
                            break;
                        }
                        word.push(next.to_ascii_uppercase());
                        chars.next();
                    }
                    out.push(word);
                }
                _ => {}
            }
        }
        out
    }

    /// The first statement of `sql` that starts with a forbidden word. A trigger's
    /// `BEGIN … END` body (with any `CASE … END` in it) is part of its `CREATE TRIGGER`.
    fn forbidden_statement(sql: &str) -> Option<String> {
        let (mut first, mut is_trigger, mut in_body, mut cases) = (None::<String>, false, false, 0);
        for token in tokens(sql) {
            match (first.as_deref(), token.as_str()) {
                (_, ";") if !in_body => (first, is_trigger) = (None, false),
                (None, word) if FORBIDDEN.contains(&word) => return Some(token),
                (None, ";") => {}
                (None, _) => first = Some(token),
                (Some("CREATE"), "TRIGGER") => is_trigger = true,
                (_, "BEGIN") if is_trigger && !in_body => in_body = true,
                (_, "CASE") if in_body => cases += 1,
                (_, "END") if in_body && cases > 0 => cases -= 1,
                (_, "END") if in_body => in_body = false,
                _ => {}
            }
        }
        None
    }

    #[test]
    fn migrations_do_not_manage_their_own_transaction_version_or_pragmas() {
        for migration in MIGRATIONS {
            assert_eq!(
                forbidden_statement(migration.sql),
                None,
                "migration {}",
                migration.version
            );
        }
    }

    #[test]
    fn the_migration_rule_allows_triggers_and_catches_transaction_control() {
        let trigger = "
            CREATE TABLE t (x INTEGER); -- BEGIN in a comment
            CREATE TRIGGER t_touch AFTER UPDATE ON t BEGIN
                UPDATE t SET x = CASE WHEN new.x > 0 THEN 1 ELSE 0 END WHERE x = 'END; BEGIN';
                DELETE FROM t WHERE x IS NULL;
            END;
            CREATE INDEX t_by_x ON t (x);
        ";
        assert_eq!(forbidden_statement(trigger), None);
        for (sql, word) in [
            ("BEGIN; CREATE TABLE t (x);", "BEGIN"),
            ("CREATE TABLE t (x); COMMIT;", "COMMIT"),
            ("CREATE TABLE t (x);\n  end transaction;", "END"),
            ("SAVEPOINT a; RELEASE a;", "SAVEPOINT"),
            (
                "CREATE TABLE t (x); /* note */ PRAGMA user_version = 3;",
                "PRAGMA",
            ),
            (
                "CREATE TRIGGER g AFTER INSERT ON t BEGIN SELECT 1; END; VACUUM;",
                "VACUUM",
            ),
            ("ROLLBACK", "ROLLBACK"),
        ] {
            assert_eq!(forbidden_statement(sql).as_deref(), Some(word), "{sql}");
        }
    }

    #[test]
    fn a_failing_migration_changes_nothing() {
        let conn = Connection::open_in_memory().unwrap();
        let good = Migration {
            version: 1,
            sql: "CREATE TABLE a (x INTEGER);",
        };
        let bad = Migration {
            version: 2,
            sql: "CREATE TABLE b (x INTEGER); THIS IS NOT SQL;",
        };
        assert!(migrate_with(&conn, Path::new(":memory:"), &[good, bad]).is_err());
        assert_eq!(user_version(&conn).unwrap(), 0);
        assert!(tables(&conn).is_empty());
    }

    #[test]
    fn pending_migrations_run_in_order_from_the_current_version() {
        let conn = Connection::open_in_memory().unwrap();
        let first = [Migration {
            version: 1,
            sql: "CREATE TABLE a (x INTEGER);",
        }];
        assert_eq!(migrate_with(&conn, Path::new("db"), &first).unwrap(), 0);
        let both = [
            Migration {
                version: 1,
                sql: "THIS WOULD FAIL IF IT RAN AGAIN;",
            },
            Migration {
                version: 2,
                sql: "ALTER TABLE a ADD COLUMN y INTEGER;",
            },
        ];
        assert_eq!(migrate_with(&conn, Path::new("db"), &both).unwrap(), 1);
        assert_eq!(user_version(&conn).unwrap(), 2);
    }

    /// The documented SQLite recipe to change a table: create the new one, copy, drop, rename.
    const REBUILD_SUBMISSIONS: &str = "
        CREATE TABLE submissions_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, language TEXT NOT NULL,
            mode TEXT NOT NULL, code TEXT NOT NULL, verdict TEXT NOT NULL, passed INTEGER NOT NULL,
            total INTEGER NOT NULL, runtime_ns INTEGER, memory_kb INTEGER, ref_ratio REAL,
            error TEXT, created_at INTEGER NOT NULL, rebuilt INTEGER NOT NULL DEFAULT 1
        );
        INSERT INTO submissions_new (id, slug, language, mode, code, verdict, passed, total,
            runtime_ns, memory_kb, ref_ratio, error, created_at)
        SELECT id, slug, language, mode, code, verdict, passed, total,
            runtime_ns, memory_kb, ref_ratio, error, created_at FROM submissions;
        DROP TABLE submissions;
        ALTER TABLE submissions_new RENAME TO submissions;
        CREATE INDEX submissions_by_slug ON submissions (slug, id);
    ";

    fn count(conn: &Connection, sql: &str) -> i64 {
        conn.query_row(sql, [], |row| row.get(0)).unwrap()
    }

    /// A store at the latest version with one submission, its case, and progress pointing at it.
    fn store_with_history() -> (tempfile::TempDir, crate::store::Store, i64) {
        use crate::store::{CaseResult, DataDir, Mode, NewSubmission, Progress, Status, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        let id = store
            .insert_submission(
                &NewSubmission {
                    slug: "a".into(),
                    language: "python".into(),
                    mode: Mode::Submit,
                    code: "pass".into(),
                    verdict: "accepted".into(),
                    passed: 1,
                    total: 1,
                    runtime_ns: None,
                    memory_kb: None,
                    ref_ratio: None,
                    error: None,
                    elapsed_seconds: None,
                },
                &[CaseResult {
                    name: "1".into(),
                    verdict: "accepted".into(),
                    ..CaseResult::default()
                }],
            )
            .unwrap();
        store
            .save_progress(&Progress {
                status: Status::Solved,
                best_submission: Some(id),
                ..Progress::new("a")
            })
            .unwrap();
        (tmp, store, id)
    }

    #[test]
    fn a_table_rebuild_keeps_the_rows_that_refer_to_it() {
        let (_tmp, store, id) = store_with_history();
        let conn = &store.conn;
        let rebuild = Migration {
            version: LATEST_VERSION + 1,
            sql: REBUILD_SUBMISSIONS,
        };
        let all: Vec<Migration> = MIGRATIONS
            .iter()
            .map(|m| Migration {
                version: m.version,
                sql: m.sql,
            })
            .chain([rebuild])
            .collect();
        assert_eq!(
            migrate_with(conn, Path::new("db"), &all).unwrap(),
            LATEST_VERSION
        );
        assert_eq!(count(conn, "SELECT count(*) FROM submission_cases"), 1);
        assert_eq!(
            count(
                conn,
                "SELECT best_submission FROM progress WHERE slug = 'a'"
            ),
            id
        );
        assert_eq!(count(conn, "SELECT rebuilt FROM submissions"), 1);
        assert_eq!(
            count(conn, "PRAGMA foreign_keys"),
            1,
            "foreign keys are on again"
        );
        // And they still hold: deleting the submission cascades as before.
        conn.execute("DELETE FROM submissions", []).unwrap();
        assert_eq!(count(conn, "SELECT count(*) FROM submission_cases"), 0);
    }

    #[test]
    fn a_migration_that_breaks_a_foreign_key_is_rolled_back() {
        let (_tmp, store, _id) = store_with_history();
        let conn = &store.conn;
        // The store has run every real migration, so only the one added here is pending.
        let next = LATEST_VERSION + 1;
        let breaking = [Migration {
            version: next,
            sql: "DELETE FROM submissions;",
        }];
        let err = migrate_with(conn, Path::new("db"), &breaking).unwrap_err();
        assert!(
            matches!(err, StoreError::ForeignKeyViolation { version, .. } if version == next),
            "{err}"
        );
        assert_eq!(user_version(conn).unwrap(), LATEST_VERSION);
        assert_eq!(count(conn, "SELECT count(*) FROM submissions"), 1);
        assert_eq!(count(conn, "SELECT count(*) FROM submission_cases"), 1);
        assert_eq!(count(conn, "PRAGMA foreign_keys"), 1);
    }

    /// A 0.2.0 store is at version 3. It opens, and every user table keeps its data; the new
    /// solve time is NULL for the submission recorded before it existed.
    #[test]
    fn a_database_from_0_2_0_opens_and_keeps_its_data() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..3]).unwrap();
        assert_eq!(user_version(&conn).unwrap(), 3);
        conn.execute_batch(
            "INSERT INTO submissions (id, slug, language, mode, code, verdict, passed, total, \
                 runtime_ns, memory_kb, ref_ratio, error, created_at) \
             VALUES (1, 'a', 'python', 'submit', 'pass', 'accepted', 1, 1, 100, 10, 1.2, NULL, 42);
             INSERT INTO submission_cases (submission, case_index, name, verdict, time_ns) \
             VALUES (1, 0, 'pack:1', 'accepted', 5);
             INSERT INTO progress (slug, status, starred, best_submission, solved_at, \
                 time_spent_ms) \
             VALUES ('a', 'solved', 1, 1, 42, 90000);
             INSERT INTO drafts (slug, language, code, updated_at) VALUES ('a', 'python', 'x', 43);
             INSERT INTO custom_cases (id, slug, input, expected, origin, source_submission, \
                 created_at) \
             VALUES (1, 'a', '[1]', '2', 'typed', NULL, 44);
             INSERT INTO settings (key, value, updated_at) VALUES ('theme', '\"paper\"', 45);
             INSERT INTO sets (id, title, description, created_at) \
             VALUES (1, 'Mine', 'mine to keep', 46);
             INSERT INTO set_items (set_id, slug, position) VALUES (1, 'a', 0);",
        )
        .unwrap();
        drop(conn);

        let store = Store::open(dir).unwrap();
        assert_eq!(store.open_report().from_version, 3);
        assert_eq!(store.open_report().to_version, LATEST_VERSION);
        assert!(store.open_report().pre_migration_backup.is_some());

        let submission = store.submission(1).unwrap().unwrap();
        assert_eq!(submission.verdict, "accepted");
        assert_eq!(submission.runtime_ns, Some(100));
        assert_eq!(submission.created_at, 42);
        assert_eq!(
            submission.solve_time_seconds, None,
            "the column did not exist when it was recorded"
        );
        assert_eq!(store.submission_cases(1).unwrap().len(), 1);
        let progress = store.progress("a").unwrap().unwrap();
        assert_eq!(
            (progress.best_submission, progress.time_spent_ms),
            (Some(1), 90_000)
        );
        assert_eq!(store.draft("a", "python").unwrap().unwrap().code, "x");
        assert_eq!(store.custom_cases("a").unwrap().len(), 1);
        assert_eq!(
            store.settings().unwrap(),
            [("theme".to_owned(), "\"paper\"".to_owned())]
        );
        // The user tables from 0.4 are kept even though this build no longer reads them.
        assert_eq!(count(&store.conn, "SELECT count(*) FROM sets"), 1);
        assert_eq!(
            count(
                &store.conn,
                "SELECT count(*) FROM set_items WHERE set_id = 1 AND slug = 'a' AND position = 0"
            ),
            1
        );
    }

    /// A 0.3.0 store is at version 4. Its solved problems take part in the review queue at once.
    #[test]
    fn a_database_from_0_3_0_opens_and_what_was_solved_then_comes_back() {
        use crate::reviews::rule::{Standing, review};
        use crate::store::{DataDir, Date, Difficulty, ManualClock, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..4]).unwrap();
        // `a`: solved at noon on 1 December 2026, after a failure. `b`: after two. `c`: only run.
        conn.execute_batch(
            "INSERT INTO submissions (slug, language, mode, code, verdict, passed, total, \
                 solve_time_seconds, created_at) VALUES
             ('a', 'python', 'submit', 'x', 'wrong_answer', 0, 1, NULL, 1796121000000),
             ('a', 'python', 'submit', 'y', 'accepted', 1, 1, 600, 1796126400000),
             ('b', 'python', 'submit', 'x', 'wrong_answer', 0, 1, NULL, 1796121000000),
             ('b', 'python', 'submit', 'x', 'wrong_answer', 0, 1, NULL, 1796122000000),
             ('b', 'python', 'submit', 'y', 'accepted', 1, 1, NULL, 1796126400000),
             ('c', 'python', 'run', 'y', 'accepted', 1, 1, NULL, 1796126400000);
             INSERT INTO drafts (slug, language, code, updated_at) VALUES ('a', 'python', 'x', 43);",
        )
        .unwrap();
        drop(conn);

        let today = Date::new(2026, 12, 6).unwrap();
        let clock = std::sync::Arc::new(ManualClock::new(today.unix_ms() + 43_200_000));
        let store = Store::open_with_clock(dir, clock).unwrap();
        assert_eq!(store.open_report().from_version, 4);
        assert_eq!(store.open_report().to_version, LATEST_VERSION);
        assert!(store.open_report().pre_migration_backup.is_some());
        let of = |slug| {
            let history = store.review_history(slug).unwrap();
            let found = review(&history, Difficulty::Easy, today);
            (found.standing, found.days)
        };
        // Both were solved on 1 December, and come back on day 1: the 2nd.
        assert_eq!(of("a"), (Standing::Due, Some(-4)));
        assert_eq!(of("b"), (Standing::Due, Some(-4)));
        assert_eq!(of("c"), (Standing::Unsolved, None));
        assert_eq!(store.draft("a", "python").unwrap().unwrap().code, "x");
        assert_eq!(store.submissions(None, None).unwrap().len(), 6);
    }

    /// A 0.4.0 store is at version 5. It opens with no lesson marked read, keeps what it had, and a
    /// mark made after that is kept across a reopen.
    #[test]
    fn a_database_from_0_4_0_opens_and_a_lesson_can_be_marked_read() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..5]).unwrap();
        assert_eq!(user_version(&conn).unwrap(), 5);
        conn.execute_batch(
            "INSERT INTO drafts (slug, language, code, updated_at) VALUES ('a', 'python', 'x', 43);",
        )
        .unwrap();
        drop(conn);

        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, 5);
        assert_eq!(store.open_report().to_version, LATEST_VERSION);
        assert!(store.open_report().pre_migration_backup.is_some());
        assert_eq!(store.draft("a", "python").unwrap().unwrap().code, "x");
        assert!(store.lesson_reads().unwrap().is_empty());
        let at = store.mark_lesson_read("big-o").unwrap();
        drop(store);
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, LATEST_VERSION);
        assert_eq!(store.lesson_read_at("big-o").unwrap(), Some(at));
    }

    /// A store at version 6 (0.5 and 0.6) opens with no quiz taken, keeps its read marks, and an
    /// attempt made after that is kept across a reopen.
    #[test]
    fn a_database_at_version_6_opens_and_a_quiz_can_be_taken() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..6]).unwrap();
        assert_eq!(user_version(&conn).unwrap(), 6);
        conn.execute_batch("INSERT INTO lesson_reads (slug, read_at) VALUES ('caching', 43);")
            .unwrap();
        drop(conn);

        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, 6);
        assert_eq!(store.open_report().to_version, LATEST_VERSION);
        assert_eq!(store.lesson_read_at("caching").unwrap(), Some(43));
        assert!(store.quiz_records().unwrap().is_empty());
        let attempt = store
            .record_quiz_attempt("choosing-a-cache", &[0, 2, 1], 2, 3)
            .unwrap();
        drop(store);
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.quiz_attempts("choosing-a-cache").unwrap(), [attempt]);
    }

    /// An attempt's answers are a JSON array and its score is within its questions.
    #[test]
    fn a_quiz_attempt_that_makes_no_sense_is_refused_by_the_table() {
        let conn = Connection::open_in_memory().unwrap();
        migrate_with(&conn, Path::new(":memory:"), MIGRATIONS).unwrap();
        let insert = |answers: &str, score: i64, questions: i64| {
            conn.execute(
                "INSERT INTO quiz_attempts (quiz, answers, score, questions, taken_at) \
                 VALUES ('q', ?1, ?2, ?3, 1)",
                rusqlite::params![answers, score, questions],
            )
        };
        assert!(insert("[0, 1]", 1, 2).is_ok());
        assert!(insert("{}", 1, 2).is_err());
        assert!(insert("not json", 1, 2).is_err());
        assert!(insert("[0]", 3, 2).is_err());
        assert!(insert("[]", 0, 0).is_err());
    }

    /// A store from before flashcards is at version 7. It opens with no card answered, keeps what it
    /// had, and an answer made after that is kept across a reopen.
    #[test]
    fn a_database_from_before_cards_opens_and_a_card_can_be_answered() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..7]).unwrap();
        assert_eq!(user_version(&conn).unwrap(), 7);
        conn.execute_batch("INSERT INTO lesson_reads (slug, read_at) VALUES ('caching', 43);")
            .unwrap();
        drop(conn);

        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, 7);
        assert_eq!(store.open_report().to_version, LATEST_VERSION);
        assert!(store.open_report().pre_migration_backup.is_some());
        assert_eq!(store.lesson_read_at("caching").unwrap(), Some(43));
        assert!(store.card_answers().unwrap().is_empty());
        let session = store
            .start_card_session(
                "system-design",
                Some("caching"),
                None,
                true,
                &["lru".to_owned()],
            )
            .unwrap();
        let answer = store
            .answer_card(session.id, "lru", true, |_, _| true)
            .unwrap()
            .unwrap();
        drop(store);
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, LATEST_VERSION);
        assert_eq!(store.card_session(session.id).unwrap(), Some(session));
        assert_eq!(store.card_answers().unwrap()["lru"], [answer]);
    }

    /// A store from before a section's sessions is at version 8. Its sessions and answers keep their
    /// ids, an id a reset removed is still never given again, the tables keep their order (sessions
    /// before answers, which a reset and a restore go by), and a session may now name no topic.
    #[test]
    fn a_database_from_before_section_sessions_keeps_its_cards() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..8]).unwrap();
        conn.execute_batch(
            "INSERT INTO card_sessions (subject, topic, every_card, cards, started_at) VALUES
                 ('system-design', 'caching', 1, '[\"lru\", \"ttl\"]', 10),
                 ('system-design', 'caching', 0, '[\"ttl\"]', 20),
                 ('system-design', 'caching', 0, '[\"ttl\"]', 30);
             INSERT INTO card_answers (session, card, right, at) VALUES
                 (1, 'lru', 0, 11), (1, 'lru', 1, 12), (3, 'ttl', 1, 31);
             DELETE FROM card_sessions WHERE id = 3;",
        )
        .unwrap();
        drop(conn);

        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, 8);
        let first = store.card_session(1).unwrap().unwrap();
        assert_eq!(first.topic.as_deref(), Some("caching"));
        assert_eq!(first.cards, ["lru", "ttl"]);
        assert!(first.every_card);
        assert_eq!(store.card_session(2).unwrap().unwrap().started_at, 20);
        // The cascade of session 3 went before; nothing else was lost.
        assert_eq!(store.card_answers().unwrap()["lru"].len(), 2);
        assert!(!store.card_answers().unwrap().contains_key("ttl"));
        let section = store
            .start_card_session("system-design", None, None, false, &["lru".to_owned()])
            .unwrap();
        assert_eq!(section.id, 4, "id 3 was taken once");
        let answer = store
            .answer_card(section.id, "lru", true, |_, _| true)
            .unwrap()
            .unwrap();
        drop(store);

        let conn = Connection::open(dir.db_path()).unwrap();
        let answer_id: i64 = conn
            .query_row("SELECT max(id) FROM card_answers", [], |row| row.get(0))
            .unwrap();
        assert_eq!(answer_id, 4, "answer 3 was taken once");
        let order: Vec<String> = conn
            .prepare("SELECT name FROM sqlite_schema WHERE name LIKE 'card%' ORDER BY rowid")
            .unwrap()
            .query_map([], |row| row.get(0))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        assert_eq!(
            order,
            [
                "card_sessions",
                "card_answers",
                "card_answers_by_card",
                "card_answers_by_session"
            ]
        );
        // A session of the section is of its due cards, never every card.
        let every = conn.execute(
            "INSERT INTO card_sessions (subject, topic, every_card, cards, started_at) \
             VALUES ('system-design', NULL, 1, '[]', 1)",
            [],
        );
        assert!(every.is_err());
        // An answer still goes with its session.
        conn.execute_batch("PRAGMA foreign_keys = ON; DELETE FROM card_sessions WHERE id = 4;")
            .unwrap();
        let left: i64 = conn
            .query_row(
                "SELECT count(*) FROM card_answers WHERE session = ?1",
                [answer.session],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(left, 0);
    }

    /// A store from before a part's sessions is at version 9. Its sessions keep their ids and
    /// cards and are of no part, a session may now name its part, and only a deck's session can.
    #[test]
    fn a_database_from_before_part_sessions_keeps_its_sessions() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..9]).unwrap();
        conn.execute_batch(
            "INSERT INTO card_sessions (subject, topic, every_card, cards, started_at) VALUES
                 ('system-design', 'caching', 1, '[\"lru\", \"ttl\"]', 10),
                 ('system-design', NULL, 0, '[\"ttl\"]', 20);
             INSERT INTO card_answers (session, card, right, at) VALUES (1, 'lru', 1, 11);",
        )
        .unwrap();
        drop(conn);

        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.open_report().from_version, 9);
        let first = store.card_session(1).unwrap().unwrap();
        assert_eq!(
            (first.topic.as_deref(), first.part, first.cards.len()),
            (Some("caching"), None, 2)
        );
        assert_eq!(store.card_session(2).unwrap().unwrap().topic, None);
        assert_eq!(store.card_answers().unwrap()["lru"].len(), 1);
        let part = store
            .start_card_session(
                "system-design",
                Some("caching"),
                Some("cache-eviction"),
                false,
                &["lru".to_owned()],
            )
            .unwrap();
        assert_eq!(part.id, 3);
        drop(store);
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(store.card_session(3).unwrap(), Some(part));
        drop(store);

        // A section's session has no deck, so no part of one.
        let conn = Connection::open(dir.db_path()).unwrap();
        let orphan = conn.execute(
            "INSERT INTO card_sessions (subject, topic, part, every_card, cards, started_at) \
             VALUES ('system-design', NULL, 'caching', 0, '[]', 1)",
            [],
        );
        assert!(orphan.is_err());
    }

    /// A 0.4.0 store's reviews, written by 0.4's steps (3, 7, 21, 60 and 150 days), take the new
    /// ones (1, 3, 7 and 30) with nothing migrated: no date the rule works out is over 30 days from
    /// the last solve, what 0.4 had finished is mastered, and a date the user chose is kept.
    #[test]
    fn a_database_from_0_4_0_takes_the_new_review_steps() {
        use crate::reviews::rule::{Standing, review};
        use crate::store::{DataDir, Date, Difficulty, ManualClock, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..5]).unwrap();
        // Noon UTC on 1 April 2026 (day 0), then days 7, 28, 88, 200 and 238: 0.4's own dates.
        // `a`: clean on each of 0.4's dates to the end, which finished it on day 238 (25 November).
        // `b`: the same but for the last, so 0.4 waited 150 days. `c`: a hint, then solved on day
        // 200. `d`: solved on day 200, then given 1 February 2027 by hand. `e`: then never.
        conn.execute_batch(
            "INSERT INTO submissions (slug, language, mode, code, verdict, passed, total, \
                 solve_time_seconds, created_at) VALUES
             ('a', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1775044800000),
             ('a', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1775649600000),
             ('a', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1777464000000),
             ('a', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1782648000000),
             ('a', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1795608000000),
             ('b', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1775044800000),
             ('b', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1775649600000),
             ('b', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1777464000000),
             ('b', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1782648000000),
             ('c', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1792324800000),
             ('d', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1792324800000),
             ('e', 'python', 'submit', 'y', 'accepted', 1, 1, 300, 1792324800000);
             INSERT INTO attempt_events (slug, what, made_at, at) VALUES
             ('c', 'hint', NULL, 1792324000000);
             INSERT INTO review_dates (slug, choice, day, set_at) VALUES
             ('d', 'day', '2027-02-01', 1792325000000),
             ('e', 'never', NULL, 1792325000000);",
        )
        .unwrap();
        drop(conn);

        let today = Date::new(2026, 12, 14).unwrap();
        let clock = std::sync::Arc::new(ManualClock::new(today.unix_ms() + 43_200_000));
        let store = Store::open_with_clock(dir, clock).unwrap();
        assert_eq!(store.open_report().from_version, 5);
        let of = |slug| {
            let history = store.review_history(slug).unwrap();
            let found = review(&history, Difficulty::Easy, today);
            let last = found.last.as_ref().expect("solved").when.day;
            if !found.by_hand {
                assert!(
                    found.day.is_none_or(|day| day.days_since(last) <= 30),
                    "{slug}: {found:?}"
                );
            }
            found
        };
        let a = of("a");
        assert_eq!(
            (a.standing, a.step, a.day),
            (Standing::Finished, None, None)
        );
        assert_eq!(a.mastered_on, Date::new(2026, 11, 25));
        // On Day 30 since 28 June: due on 28 July, not on 25 November.
        let b = of("b");
        assert_eq!((b.standing, b.step), (Standing::Due, Some(3)));
        assert_eq!((b.day, b.days), (Date::new(2026, 7, 28), Some(-139)));
        let c = of("c");
        assert_eq!((c.standing, c.step), (Standing::Due, Some(0)));
        assert_eq!(c.day, Date::new(2026, 10, 19));
        let d = of("d");
        assert_eq!(
            (d.standing, d.step, d.by_hand),
            (Standing::Coming, Some(0), true)
        );
        assert_eq!((d.day, d.days), (Date::new(2027, 2, 1), Some(49)));
        let e = of("e");
        assert_eq!(
            (e.standing, e.day, e.by_hand),
            (Standing::Never, None, true)
        );
    }

    #[test]
    fn a_database_from_before_case_messages_opens_and_its_cases_have_none() {
        use crate::store::{DataDir, Store};
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = DataDir::new(tmp.path());
        let conn = Connection::open(dir.db_path()).unwrap();
        migrate_with(&conn, &dir.db_path(), &MIGRATIONS[..1]).unwrap();
        conn.execute_batch(
            "INSERT INTO submissions (id, slug, language, mode, code, verdict, passed, total, \
                 created_at) \
             VALUES (1, 'a', 'python', 'submit', 'pass', 'runtime_error', 0, 1, 0);
             INSERT INTO submission_cases (submission, case_index, name, verdict, stderr) \
             VALUES (1, 0, 'pack:1', 'runtime_error', 'printed');",
        )
        .unwrap();
        drop(conn);

        let store = Store::open(dir).unwrap();
        assert_eq!(store.open_report().from_version, 1);
        assert_eq!(store.open_report().to_version, LATEST_VERSION);
        assert!(store.open_report().pre_migration_backup.is_some());
        let cases = store.submission_cases(1).unwrap();
        assert_eq!(cases.len(), 1);
        assert_eq!(cases[0].stderr.as_deref(), Some("printed"));
        assert_eq!(cases[0].message, None);
    }

    #[test]
    fn a_newer_database_is_refused() {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "user_version", 9).unwrap();
        let only = [Migration {
            version: 1,
            sql: "CREATE TABLE a (x INTEGER);",
        }];
        let err = migrate_with(&conn, Path::new("db"), &only).unwrap_err();
        assert!(matches!(
            err,
            StoreError::SchemaTooNew {
                found: 9,
                supported: 1,
                ..
            }
        ));
        assert!(tables(&conn).is_empty());
    }
}
