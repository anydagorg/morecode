//! Putting a backup back: every user table's rows replaced with a backup file's, in one
//! transaction, after a copy of what was there.
//!
//! The file is any database a backup wrote: one from [`Store::backup_bytes`], a daily copy, a
//! copy taken before a migration or a restore, or a whole `morecode.db`. In order:
//!
//! 1. It is written to a partial file in `backups/` and checked: an SQLite database that passes
//!    `quick_check`, at a schema version from 1 to [`LATEST_VERSION`].
//! 2. That copy is migrated to [`LATEST_VERSION`], and must then have exactly the user tables
//!    and columns of this build.
//! 3. In one write transaction on the live database: the data as it is now is copied to
//!    `backups/morecode-before-restore-YYYY-MM-DD-HHMMSS.db`, every user table and their rows in
//!    `sqlite_sequence` are emptied and filled from the backup, and the foreign keys are checked.
//!    Any failure rolls it all back. The copy taken before is never deleted automatically.
//!
//! The index tables are not touched: the packs on this machine fill them, and progress on a
//! problem of a pack this machine does not have is kept by its slug like any other.

use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{Connection, OpenFlags, Transaction, TransactionBehavior};

use super::Store;
use super::backup::{fresh_copy, new_partial_path, remove_partial};
use super::error::{Result, StoreError};
use super::migrations::{self, LATEST_VERSION};

/// The first bytes of every SQLite database file.
const SQLITE_HEADER: &[u8] = b"SQLite format 3\0";

/// The schema name the backup is attached under.
const ATTACHED: &str = "restored";

/// What a restore did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Restored {
    /// The schema version the backup was at, before it was migrated to [`LATEST_VERSION`].
    pub from_version: i64,
    /// How many rows each user table holds now.
    pub rows: BTreeMap<String, u64>,
    /// The copy of the data as it was just before.
    pub before_restore: PathBuf,
}

/// A user table and its columns, in order.
pub(super) type Table = (String, Vec<String>);

/// The user tables of [`LATEST_VERSION`] and their columns, from the migrations themselves. The
/// foreign keys are checked once all are filled, so their order does not matter.
pub(super) fn user_tables() -> Result<Vec<Table>> {
    let conn = Connection::open_in_memory()?;
    migrations::migrate(&conn, Path::new(":memory:"))?;
    tables_of(&conn, "main")
}

fn tables_of(conn: &Connection, schema: &str) -> Result<Vec<Table>> {
    let names: Vec<String> = conn
        .prepare(&format!(
            "SELECT name FROM {schema}.sqlite_schema \
             WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY rowid"
        ))?
        .query_map([], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?;
    names
        .into_iter()
        .map(|name| {
            let columns = columns_of(conn, schema, &name)?;
            Ok((name, columns))
        })
        .collect()
}

fn columns_of(conn: &Connection, schema: &str, table: &str) -> Result<Vec<String>> {
    Ok(conn
        .prepare("SELECT name FROM pragma_table_info(?1, ?2)")?
        .query_map([table, schema], |row| row.get(0))?
        .collect::<rusqlite::Result<_>>()?)
}

fn not_a_backup(detail: impl Into<String>) -> StoreError {
    StoreError::NotABackup {
        detail: detail.into(),
    }
}

/// SQLite's errors on a file that is not a database, or a damaged one.
fn unreadable(error: StoreError) -> StoreError {
    match error {
        StoreError::Sqlite(rusqlite::Error::SqliteFailure(failure, _))
            if matches!(
                failure.code,
                rusqlite::ErrorCode::NotADatabase | rusqlite::ErrorCode::DatabaseCorrupt
            ) =>
        {
            not_a_backup("the file is damaged or is not a database")
        }
        other => other,
    }
}

/// Check the backup at `path` and bring it to [`LATEST_VERSION`]; returns the version it was at.
fn prepare(path: &Path, expected: &[Table]) -> Result<i64> {
    let conn = Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    // A WAL-mode file would leave -wal and -shm files beside it.
    let _: String = conn
        .pragma_update_and_check(None, "journal_mode", "DELETE", |row| row.get(0))
        .map_err(StoreError::from)
        .map_err(unreadable)?;
    let check: String = conn
        .query_row("PRAGMA quick_check", [], |row| row.get(0))
        .map_err(StoreError::from)
        .map_err(unreadable)?;
    if check != "ok" {
        return Err(not_a_backup(format!("its integrity check says {check}")));
    }
    let found = migrations::user_version(&conn)?;
    if found < 1 {
        return Err(not_a_backup("it has no MoreCode schema version"));
    }
    if found > LATEST_VERSION {
        return Err(StoreError::BackupTooNew {
            found,
            supported: LATEST_VERSION,
        });
    }
    migrations::migrate(&conn, path).map_err(|error| match error {
        StoreError::Sqlite(error) => not_a_backup(format!("it cannot be migrated: {error}")),
        StoreError::ForeignKeyViolation { detail, .. } => {
            not_a_backup(format!("a row refers to one it does not have ({detail})"))
        }
        other => other,
    })?;
    for (table, columns) in expected {
        let found = columns_of(&conn, "main", table)?;
        if found.is_empty() {
            return Err(not_a_backup(format!("it has no `{table}` table")));
        }
        if &found != columns {
            return Err(not_a_backup(format!(
                "its `{table}` table has other columns than MoreCode's"
            )));
        }
    }
    conn.close().map_err(|(_, e)| e)?;
    Ok(found)
}

pub(super) fn quoted(name: &str) -> String {
    format!("\"{}\"", name.replace('"', "\"\""))
}

impl Store {
    /// Replace all the user data with the backup in `bytes`. See the [module](self) for the
    /// steps; on any error nothing was changed.
    pub fn restore_backup(&self, bytes: &[u8]) -> Result<Restored> {
        if !bytes.starts_with(SQLITE_HEADER) {
            return Err(not_a_backup(if bytes.is_empty() {
                "the file is empty"
            } else {
                "the file is not an SQLite database"
            }));
        }
        let partial = new_partial_path(&self.dir)?;
        let restored = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&partial)
            .and_then(|mut file| file.write_all(bytes))
            .map_err(|e| StoreError::io("write", &partial, e))
            .and_then(|()| self.restore_from(&partial));
        let removed = remove_partial(&partial);
        let restored = restored?;
        removed?;
        Ok(restored)
    }

    fn restore_from(&self, partial: &Path) -> Result<Restored> {
        let tables = user_tables()?;
        let from_version = prepare(partial, &tables)?;
        self.conn.execute(
            &format!("ATTACH DATABASE ?1 AS {ATTACHED}"),
            [partial.to_string_lossy()],
        )?;
        let replaced = self.replace_tables(&tables, from_version);
        let detached = self
            .conn
            .execute_batch(&format!("DETACH DATABASE {ATTACHED}"));
        let replaced = replaced?;
        detached?;
        Ok(replaced)
    }

    fn replace_tables(&self, tables: &[Table], from_version: i64) -> Result<Restored> {
        let (tx, before_restore) = self.copy_then_lock("before-restore")?;
        let replaced = replace_in(tx, tables);
        match replaced {
            Ok(rows) => Ok(Restored {
                from_version,
                rows,
                before_restore,
            }),
            Err(error) => {
                // Nothing changed, so the copy is the data as it still is.
                let _ = fs::remove_file(&before_restore);
                Err(error)
            }
        }
    }
}

impl Store {
    /// Copy the data as it is, to `backups/morecode-<what>-<UTC date>-<HHMMSS>.db`, then take the
    /// write lock. A backup cannot read the database while its own connection holds that lock, so
    /// the copy comes first; if another connection wrote in between, the copy is taken again, so
    /// it always holds what the caller replaces or clears.
    pub(super) fn copy_then_lock(&self, what: &str) -> Result<(Transaction<'_>, PathBuf)> {
        let data_version = || -> Result<i64> {
            Ok(self
                .conn
                .pragma_query_value(None, "data_version", |row| row.get(0))?)
        };
        let mut tries = 0;
        loop {
            let seen = data_version()?;
            let copy = fresh_copy(&self.conn, &self.dir, what, self.now_ms())?;
            let locked = Transaction::new_unchecked(&self.conn, TransactionBehavior::Immediate)
                .map_err(StoreError::from)
                .and_then(|tx| Ok((data_version()? == seen, tx)));
            match locked {
                Ok((true, tx)) => return Ok((tx, copy)),
                Ok((false, tx)) if tries < COPY_TRIES => {
                    drop(tx);
                    let _ = fs::remove_file(&copy);
                    tries += 1;
                }
                Ok((false, _)) => {
                    let _ = fs::remove_file(&copy);
                    return Err(StoreError::BackupBusy {
                        path: copy,
                        waited: Duration::ZERO,
                    });
                }
                Err(error) => {
                    let _ = fs::remove_file(&copy);
                    return Err(error);
                }
            }
        }
    }
}

/// How many times the copy before a restore is taken again because of writes meanwhile.
const COPY_TRIES: u32 = 5;

/// Fill the user tables from the attached backup and commit; dropping `tx` on an error rolls it
/// all back. Returns the rows each table holds.
fn replace_in(tx: Transaction<'_>, tables: &[Table]) -> Result<BTreeMap<String, u64>> {
    {
        // Checked once, below, when every table is full again.
        tx.pragma_update(None, "defer_foreign_keys", true)?;
        let names: Vec<&str> = tables.iter().map(|(name, _)| name.as_str()).collect();
        for name in names.iter().rev() {
            tx.execute(&format!("DELETE FROM main.{}", quoted(name)), [])?;
        }
        for (name, columns) in tables {
            let columns = columns
                .iter()
                .map(|column| quoted(column))
                .collect::<Vec<_>>()
                .join(", ");
            let table = quoted(name);
            tx.execute(
                &format!(
                    "INSERT INTO main.{table} ({columns}) \
                     SELECT {columns} FROM {ATTACHED}.{table}"
                ),
                [],
            )?;
        }
        let list = names
            .iter()
            .map(|name| format!("'{}'", name.replace('\'', "''")))
            .collect::<Vec<_>>()
            .join(", ");
        let has_sequence = |schema: &str| -> rusqlite::Result<bool> {
            tx.query_row(
                &format!(
                    "SELECT count(*) FROM {schema}.sqlite_schema WHERE name = 'sqlite_sequence'"
                ),
                [],
                |row| row.get::<_, i64>(0).map(|n| n > 0),
            )
        };
        if has_sequence("main")? {
            tx.execute(
                &format!("DELETE FROM main.sqlite_sequence WHERE name IN ({list})"),
                [],
            )?;
            if has_sequence(ATTACHED)? {
                tx.execute(
                    &format!(
                        "INSERT INTO main.sqlite_sequence (name, seq) \
                         SELECT name, seq FROM {ATTACHED}.sqlite_sequence WHERE name IN ({list})"
                    ),
                    [],
                )?;
            }
        }
        let broken: Option<String> = tx
            .prepare("PRAGMA main.foreign_key_check")?
            .query_map([], |row| {
                Ok(format!(
                    "a row of `{}` refers to a row of `{}` it does not have",
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(2)?
                ))
            })?
            .next()
            .transpose()?;
        if let Some(broken) = broken {
            // Dropping `tx` rolls everything back.
            return Err(not_a_backup(broken));
        }
        let mut rows = BTreeMap::new();
        for name in &names {
            let count: i64 = tx.query_row(
                &format!("SELECT count(*) FROM main.{}", quoted(name)),
                [],
                |row| row.get(0),
            )?;
            rows.insert((*name).to_owned(), count.unsigned_abs());
        }
        tx.commit()?;
        Ok(rows)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_user_tables_are_those_of_the_migrations_and_no_index_table() {
        let tables = user_tables().unwrap();
        let names: Vec<&str> = tables.iter().map(|(name, _)| name.as_str()).collect();
        assert!(names.contains(&"submissions"), "{names:?}");
        assert!(names.contains(&"settings"), "{names:?}");
        assert!(!names.contains(&"problems"), "{names:?}");
        assert!(!names.iter().any(|name| name.starts_with("sqlite_")));
    }

    #[test]
    fn a_name_is_quoted_whole() {
        assert_eq!(quoted("a\"b"), "\"a\"\"b\"");
    }
}
