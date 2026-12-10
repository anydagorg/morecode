//! Forward-only, versioned migrations of the user tables.
//!
//! The version is SQLite's `user_version`. Every pending migration runs in one write transaction
//! together with the version bump, so a failure leaves the database exactly as it was. A database
//! whose version is newer than [`LATEST_VERSION`] is refused before anything touches it.
//!
//! To change the user tables, append a migration: never edit or reorder a released one.

use std::path::Path;

use rusqlite::{Connection, Transaction, TransactionBehavior};

use super::error::{Result, StoreError};

pub(crate) struct Migration {
    pub(crate) version: i64,
    pub(crate) sql: &'static str,
}

pub(crate) const MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    sql: include_str!("migrations/0001_user_tables.sql"),
}];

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
        tx.pragma_update(None, "user_version", migration.version)?;
    }
    tx.commit()?;
    Ok(found)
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

    #[test]
    fn migrations_do_not_manage_their_own_transaction_or_version() {
        for migration in MIGRATIONS {
            let sql = migration.sql.to_ascii_uppercase();
            for word in ["BEGIN", "COMMIT", "ROLLBACK", "USER_VERSION", "VACUUM"] {
                assert!(
                    !sql.contains(word),
                    "migration {} says {word}",
                    migration.version
                );
            }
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
