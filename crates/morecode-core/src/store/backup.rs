//! Backups of the user data, written with SQLite's online backup API.
//!
//! - Daily: `backups/morecode-YYYY-MM-DD.db` (UTC date), at most one a day. Today's and the
//!   newest [`KEEP_DAILY`] − 1 others are kept, older ones deleted: today's is kept even when a
//!   wrong clock left copies dated in the future.
//! - Before a migration: `backups/morecode-before-vN-YYYY-MM-DD-HHMMSS.db` (UTC), where `N` is
//!   the version being left; `-2`, `-3`… is added if that name is taken. Always a fresh copy,
//!   never deleted automatically.
//! - Before a restore: `backups/morecode-before-restore-YYYY-MM-DD-HHMMSS.db`, the same way (see
//!   [`super::restore`]).
//! - On demand: [`Store::backup_bytes`], the same copy given as bytes, for a backup the user keeps.
//!
//! A copy is written to a `.partial` file of its own (named by process id and a counter, so
//! simultaneous backups never share one), stripped of the index tables (the packs rebuild them),
//! vacuumed, checked with `PRAGMA quick_check`, synced, and only then linked to its final name,
//! which never replaces an existing file. So a file with a final name is always a whole, valid
//! database, and nothing a backup wrote is ever overwritten. A crash can leave the `.partial`
//! file behind; [`Store::remove_stale_partials`] deletes it.

use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

use rusqlite::Connection;
use rusqlite::backup::{Backup, StepResult};

use super::clock::Date;
use super::error::{Result, StoreError};
use super::index;
use super::paths::{self, DataDir};
use super::{BUSY_TIMEOUT, Store};

/// How many daily backups are kept.
pub const KEEP_DAILY: usize = 7;

const PREFIX: &str = "morecode-";
const SUFFIX: &str = ".db";
const PARTIAL: &str = ".partial";

/// A partial file this old is stale even while a process with its id runs: no backup takes this
/// long, and the id may have been given to another process.
const STALE_AFTER: Duration = Duration::from_secs(5 * 60);

/// Numbers the partial files of this process.
static PARTIALS: AtomicU64 = AtomicU64::new(0);

fn daily_name(date: Date) -> String {
    format!("{PREFIX}{date}{SUFFIX}")
}

fn daily_date(file_name: &str) -> Option<Date> {
    Date::parse(file_name.strip_prefix(PREFIX)?.strip_suffix(SUFFIX)?)
}

fn partial_name(pid: u32, number: u64) -> String {
    format!("{PREFIX}{pid}-{number}{PARTIAL}")
}

/// The process id in the name of a partial file, or of the journal files SQLite keeps beside one.
fn partial_pid(file_name: &str) -> Option<u32> {
    let name = ["-journal", "-wal", "-shm"]
        .iter()
        .find_map(|side| file_name.strip_suffix(side))
        .unwrap_or(file_name);
    let (pid, number) = name
        .strip_prefix(PREFIX)?
        .strip_suffix(PARTIAL)?
        .split_once('-')?;
    number.parse::<u64>().ok()?;
    pid.parse().ok()
}

/// Whether a process with this id runs. Without `/proc` there is no telling, so it is taken to,
/// and only the age of its files counts.
fn is_running(pid: u32) -> bool {
    let proc = Path::new("/proc");
    !proc.join("self").exists() || proc.join(pid.to_string()).exists()
}

impl Store {
    /// Write today's backup if there is none yet, then delete all daily backups but today's and
    /// the newest [`KEEP_DAILY`] − 1 others. Returns the path written, or `None` when today's
    /// already existed.
    pub fn daily_backup(&self) -> Result<Option<PathBuf>> {
        self.daily_backup_on(self.clock.today())
    }

    /// [`Store::daily_backup`] for a given date.
    pub fn daily_backup_on(&self, date: Date) -> Result<Option<PathBuf>> {
        let dest = self.dir.backups_dir().join(daily_name(date));
        let written = if dest.exists() {
            None
        } else {
            // Another call may publish today's copy first; then this one is dropped.
            let partial = write_partial(&self.conn, &self.dir)?;
            publish(&partial, [dest])?
        };
        let others: Vec<_> = self
            .daily_backups()?
            .into_iter()
            .filter(|(day, _)| *day != date)
            .collect();
        let excess = others.len().saturating_sub(KEEP_DAILY - 1);
        for (_, path) in &others[..excess] {
            fs::remove_file(path).map_err(|e| StoreError::io("delete", path, e))?;
        }
        Ok(written)
    }

    /// Delete the partial files that backups left in `backups/` by crashing: those whose process
    /// no longer runs, and those not written to for five minutes. Returns what was deleted.
    pub fn remove_stale_partials(&self) -> Result<Vec<PathBuf>> {
        let dir = self.dir.backups_dir();
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(StoreError::io("read", dir, e)),
        };
        let now = SystemTime::now();
        let mut removed = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|e| StoreError::io("read", &dir, e))?;
            let Some(pid) = entry.file_name().to_str().and_then(partial_pid) else {
                continue;
            };
            // The file's own time, not the store's clock: the file system stamped it.
            let old = entry
                .metadata()
                .and_then(|meta| meta.modified())
                .ok()
                .and_then(|modified| now.duration_since(modified).ok())
                .is_some_and(|age| age >= STALE_AFTER);
            if old || !is_running(pid) {
                let path = entry.path();
                remove_if_present(&path)?;
                removed.push(path);
            }
        }
        removed.sort();
        Ok(removed)
    }

    /// The daily backups on disk, oldest first.
    pub fn daily_backups(&self) -> Result<Vec<(Date, PathBuf)>> {
        let dir = self.dir.backups_dir();
        let entries = match fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) => return Err(StoreError::io("read", dir, e)),
        };
        let mut found = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|e| StoreError::io("read", &dir, e))?;
            let date = entry.file_name().to_str().and_then(daily_date);
            if let Some(date) = date {
                found.push((date, entry.path()));
            }
        }
        found.sort();
        Ok(found)
    }
}

/// How many names a pre-migration copy tries before giving up.
const MAX_NAME_TRIES: u32 = 1000;

/// Copy the database before migrating away from `version`, at `now_ms`. Always a fresh copy,
/// under a name no other file has.
pub(crate) fn before_migration(
    conn: &Connection,
    dir: &DataDir,
    version: i64,
    now_ms: i64,
) -> Result<PathBuf> {
    fresh_copy(conn, dir, &format!("before-v{version}"), now_ms)
}

/// Copy the database to `backups/morecode-<what>-YYYY-MM-DD-HHMMSS.db` (UTC, at `now_ms`), with
/// `-2`, `-3`… added if that name is taken. Always a fresh copy, never deleted automatically.
pub(super) fn fresh_copy(
    conn: &Connection,
    dir: &DataDir,
    what: &str,
    now_ms: i64,
) -> Result<PathBuf> {
    let date = Date::from_unix_ms(now_ms);
    let seconds = now_ms.div_euclid(1000).rem_euclid(86_400);
    let stem = format!(
        "{PREFIX}{what}-{date}-{:02}{:02}{:02}",
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60
    );
    let backups = dir.backups_dir();
    let names = (1..=MAX_NAME_TRIES).map(|n| match n {
        1 => backups.join(format!("{stem}{SUFFIX}")),
        n => backups.join(format!("{stem}-{n}{SUFFIX}")),
    });
    let partial = write_partial(conn, dir)?;
    publish(&partial, names)?.ok_or_else(|| {
        StoreError::io(
            "name",
            backups.join(format!("{stem}{SUFFIX}")),
            io::Error::new(io::ErrorKind::AlreadyExists, "every name is taken"),
        )
    })
}

/// A new, empty-named partial file in `backups/` for this process to write, which
/// [`Store::remove_stale_partials`] deletes if a crash leaves it behind.
pub(super) fn new_partial_path(dir: &DataDir) -> Result<PathBuf> {
    let backups = dir.backups_dir();
    paths::create_private_dir(&backups)?;
    let number = PARTIALS.fetch_add(1, Ordering::Relaxed);
    let partial = backups.join(partial_name(std::process::id(), number));
    // Left by a process that crashed and had the same id.
    remove_partial(&partial)?;
    Ok(partial)
}

/// Delete a partial file and the journal files SQLite may have left beside it.
pub(super) fn remove_partial(partial: &Path) -> Result<()> {
    remove_if_present(partial)?;
    for side in ["-journal", "-wal", "-shm"] {
        let mut name = partial.as_os_str().to_owned();
        name.push(side);
        remove_if_present(Path::new(&name))?;
    }
    Ok(())
}

impl Store {
    /// A backup of the user data now, as the bytes of a database file: the same kind of copy as
    /// the daily one (no index tables, vacuumed, checked). The server goes on working meanwhile.
    pub fn backup_bytes(&self) -> Result<Vec<u8>> {
        let partial = write_partial(&self.conn, &self.dir)?;
        let read = fs::read(&partial).map_err(|e| StoreError::io("read", &partial, e));
        let removed = remove_partial(&partial);
        let bytes = read?;
        removed?;
        Ok(bytes)
    }
}

/// Write a checked, synced copy of the user data to a new `.partial` file in `backups/`.
fn write_partial(conn: &Connection, dir: &DataDir) -> Result<PathBuf> {
    let partial = new_partial_path(dir)?;
    let result = copy_user_data(conn, &partial).and_then(|()| {
        File::open(&partial)
            .and_then(|file| file.sync_all())
            .map_err(|e| StoreError::io("sync", &partial, e))
    });
    match result {
        Ok(()) => Ok(partial),
        Err(e) => {
            let _ = remove_partial(&partial);
            Err(e)
        }
    }
}

/// Give `partial` the first of `names` that no file has; returns that name, or `None` when
/// every one is taken. Never replaces a file. `partial` is gone afterwards either way.
fn publish(partial: &Path, names: impl IntoIterator<Item = PathBuf>) -> Result<Option<PathBuf>> {
    let published = names
        .into_iter()
        .find_map(|name| match link_new(partial, &name) {
            Ok(true) => Some(Ok(name)),
            Ok(false) => None,
            Err(e) => Some(Err(e)),
        })
        .transpose();
    let removed = remove_if_present(partial);
    let published = published?;
    removed?;
    // Make the new name durable.
    if let Some(backups) = published.as_deref().and_then(Path::parent) {
        File::open(backups)
            .and_then(|d| d.sync_all())
            .map_err(|e| StoreError::io("sync", backups, e))?;
    }
    Ok(published)
}

/// Give `partial` the name `dest` too, unless a file has it already; returns whether it did.
fn link_new(partial: &Path, dest: &Path) -> Result<bool> {
    match fs::hard_link(partial, dest) {
        Ok(()) => Ok(true),
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => Ok(false),
        // A file system without hard links (FAT, some network ones): rename instead.
        Err(_) if !dest.exists() => fs::rename(partial, dest)
            .map(|()| true)
            .map_err(|e| StoreError::io("rename", partial, e)),
        Err(_) => Ok(false),
    }
}

/// The pause before trying a busy or locked backup again.
const RETRY_PAUSE: Duration = Duration::from_millis(25);

fn copy_user_data(conn: &Connection, path: &Path) -> Result<()> {
    let mut copy = Connection::open(path)?;
    copy_pages(conn, &mut copy, path)?;
    // A standalone file: no -wal or -shm beside it.
    let mode: String =
        copy.pragma_update_and_check(None, "journal_mode", "DELETE", |row| row.get(0))?;
    if !mode.eq_ignore_ascii_case("delete") {
        return Err(StoreError::BadBackup {
            path: path.to_owned(),
            detail: format!("journal mode stayed {mode}"),
        });
    }
    index::drop_all(&copy)?;
    copy.execute_batch("VACUUM")?;
    let check: String = copy.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
    if check != "ok" {
        return Err(StoreError::BadBackup {
            path: path.to_owned(),
            detail: check,
        });
    }
    copy.close().map_err(|(_, e)| e)?;
    Ok(())
}

/// Copy every page in one step. One step reads in one transaction, so the copy is a consistent
/// snapshot and writers on other connections carry on (WAL). Copying a few pages at a time instead
/// would restart from the first page after every write from another connection, and under steady
/// writes never finish. A busy or locked step is retried for up to [`BUSY_TIMEOUT`].
fn copy_pages(conn: &Connection, copy: &mut Connection, path: &Path) -> Result<()> {
    let backup = Backup::new(conn, copy)?;
    let deadline = Instant::now() + BUSY_TIMEOUT;
    loop {
        match backup.step(-1)? {
            StepResult::Done => return Ok(()),
            _ if Instant::now() < deadline => thread::sleep(RETRY_PAUSE),
            _ => {
                return Err(StoreError::BackupBusy {
                    path: path.to_owned(),
                    waited: BUSY_TIMEOUT,
                });
            }
        }
    }
}

fn remove_if_present(path: &Path) -> Result<()> {
    match fs::remove_file(path) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(StoreError::io("delete", path, e)),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::ManualClock;
    use std::sync::Arc;

    fn draft_in(path: &Path) -> String {
        Connection::open(path)
            .unwrap()
            .query_row("SELECT code FROM drafts", [], |row| row.get(0))
            .unwrap()
    }

    #[test]
    fn every_pre_migration_copy_is_fresh_and_none_is_overwritten() {
        let tmp = tempfile::TempDir::new().unwrap();
        let date = Date::new(2026, 12, 10).unwrap();
        let store =
            Store::open_with_clock(DataDir::new(tmp.path()), Arc::new(ManualClock::at(date)))
                .unwrap();
        let at = date.unix_ms() + ((13 * 60 + 4) * 60 + 5) * 1000 + 678;
        let backups = tmp.path().join("backups");

        store.save_draft("a", "python", "first").unwrap();
        let first = before_migration(&store.conn, &store.dir, 1, at).unwrap();
        assert_eq!(
            first,
            backups.join("morecode-before-v1-2026-12-10-130405.db")
        );
        let first_bytes = fs::read(&first).unwrap();

        store.save_draft("a", "python", "second").unwrap();
        let second = before_migration(&store.conn, &store.dir, 1, at).unwrap();
        assert_eq!(
            second,
            backups.join("morecode-before-v1-2026-12-10-130405-2.db")
        );
        store.save_draft("a", "python", "third").unwrap();
        let third = before_migration(&store.conn, &store.dir, 1, at + 1000).unwrap();
        assert_eq!(
            third,
            backups.join("morecode-before-v1-2026-12-10-130406.db")
        );

        assert_eq!(fs::read(&first).unwrap(), first_bytes, "never overwritten");
        assert_eq!(draft_in(&first), "first");
        assert_eq!(draft_in(&second), "second", "a fresh copy, not the old one");
        assert_eq!(draft_in(&third), "third");
        assert_eq!(store.daily_backups().unwrap(), vec![]);
    }

    #[test]
    fn only_partials_that_no_backup_is_writing_are_removed() {
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        assert_eq!(
            store.remove_stale_partials().unwrap(),
            Vec::<PathBuf>::new()
        );
        let backups = tmp.path().join("backups");
        fs::create_dir(&backups).unwrap();

        let ours = std::process::id();
        // Above the kernel's highest process id.
        let gone = u32::MAX;
        let put = |name: String, age: Duration| {
            let path = backups.join(name);
            let file = File::create(&path).unwrap();
            file.set_modified(SystemTime::now() - age).unwrap();
            path
        };
        let now = Duration::ZERO;
        let long_ago = STALE_AFTER + Duration::from_secs(1);
        let mut stale = vec![
            put(partial_name(gone, 0), now),
            put(format!("{}-journal", partial_name(gone, 0)), now),
            put(format!("{}-wal", partial_name(gone, 1)), now),
            put(format!("{}-shm", partial_name(gone, 1)), now),
            put(partial_name(ours, 900), long_ago),
        ];
        let kept = [
            put(partial_name(ours, 901), now),
            put("morecode-2026-12-10.db".to_owned(), long_ago),
            put(
                "morecode-before-v1-2026-12-10-130405.db".to_owned(),
                long_ago,
            ),
            put("notes.partial".to_owned(), long_ago),
            put("morecode-x-0.partial".to_owned(), long_ago),
        ];

        stale.sort();
        assert_eq!(store.remove_stale_partials().unwrap(), stale);
        assert!(stale.iter().all(|path| !path.exists()));
        assert!(kept.iter().all(|path| path.exists()), "{kept:?}");
    }

    #[test]
    fn only_exact_daily_names_are_daily_backups() {
        assert_eq!(
            daily_date("morecode-2026-12-10.db"),
            Date::new(2026, 12, 10)
        );
        for other in [
            "morecode-before-v1-2026-12-10-130405.db",
            "morecode-12345-0.partial",
            "morecode-2026-12-10.db.partial",
            "morecode-2026-12-10.db-wal",
            "morecode-2026-02-30.db",
            "notes-2026-12-10.db",
            "morecode.db",
        ] {
            assert_eq!(daily_date(other), None, "{other}");
        }
    }
}
