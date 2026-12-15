//! The one error type of the store.

use std::io;
use std::path::PathBuf;
use std::time::Duration;

/// What can go wrong in the store.
#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    /// None of `MORECODE_HOME`, `XDG_DATA_HOME` or `HOME` gives a directory.
    #[error("no data directory: set MORECODE_HOME, XDG_DATA_HOME or HOME")]
    NoDataDir,

    /// `MORECODE_HOME` names a relative path, which would move with the working directory.
    #[error("{var} must be an absolute path, not {}", .path.display())]
    RelativeDataDir { var: &'static str, path: PathBuf },

    /// A file-system operation failed.
    #[error("cannot {action} {}: {source}", .path.display())]
    Io {
        action: &'static str,
        path: PathBuf,
        #[source]
        source: io::Error,
    },

    /// The database was written by a newer MoreCode. It is left untouched.
    #[error(
        "{} is at schema version {found}, newer than version {supported} that this MoreCode \
         knows; update MoreCode to open it",
        .path.display()
    )]
    SchemaTooNew {
        path: PathBuf,
        found: i64,
        supported: i64,
    },

    /// A migration left a row referring to one that does not exist. It was rolled back.
    #[error(
        "migration to schema version {version} broke a foreign key ({detail}); nothing was changed"
    )]
    ForeignKeyViolation { version: i64, detail: String },

    /// The database stayed locked for the whole wait, so no backup was written.
    #[error(
        "the database stayed busy for {} s, so the backup {} was not written; try again",
        .waited.as_secs(),
        .path.display()
    )]
    BackupBusy { path: PathBuf, waited: Duration },

    /// A backup copy failed its integrity check, so it was not kept.
    #[error("the backup {} failed its integrity check: {detail}", .path.display())]
    BadBackup { path: PathBuf, detail: String },

    /// A file given to restore is not a MoreCode backup. Nothing was changed.
    #[error("this is not a MoreCode backup: {detail}; nothing was changed")]
    NotABackup { detail: String },

    /// A file given to restore was written by a newer MoreCode. Nothing was changed.
    #[error(
        "this backup is at schema version {found}, newer than version {supported} that this \
         MoreCode knows; update MoreCode to restore it. Nothing was changed"
    )]
    BackupTooNew { found: i64, supported: i64 },

    /// A value the caller passed cannot be stored as given.
    #[error("invalid {field}: {reason}")]
    Invalid {
        field: &'static str,
        reason: &'static str,
    },

    /// SQLite reported an error.
    #[error("database error: {0}")]
    Sqlite(#[from] rusqlite::Error),
}

impl StoreError {
    pub(crate) fn io(action: &'static str, path: impl Into<PathBuf>, source: io::Error) -> Self {
        Self::Io {
            action,
            path: path.into(),
            source,
        }
    }
}

/// The result type of every store function.
pub type Result<T, E = StoreError> = std::result::Result<T, E>;
