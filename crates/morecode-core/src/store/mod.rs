//! The SQLite store: `morecode.db` in the data directory, and its backups.
//!
//! All SQL in MoreCode lives in this module. Each table has typed functions on [`Store`]:
//!
//! | Tables | Functions |
//! |---|---|
//! | `submissions`, `submission_cases` | [`Store::insert_submission`], [`Store::submission`], [`Store::submissions`], [`Store::submission_cases`], [`Store::solve_times`] |
//! | `problems`, `submissions` (for the stats) | [`Store::stats_input`] |
//! | `progress` | [`Store::progress`], [`Store::all_progress`], [`Store::save_progress`], [`Store::set_starred`], [`Store::starred`] |
//! | `submissions`, `submission_cases` and `progress` together | [`Store::record_submission`] |
//! | `drafts` | [`Store::draft`], [`Store::save_draft`], [`Store::delete_draft`] |
//! | `not_run` | [`Store::not_run`], [`Store::not_run_of`], [`Store::save_draft_keeping`] |
//! | `review_dates`, `attempt_events` | [`Store::review_history`], [`Store::review_histories`], [`Store::set_review_date`], [`Store::start_review`], [`Store::note_opened`] |
//! | `quiz_attempts` | [`Store::record_quiz_attempt`], [`Store::quiz_attempts`], [`Store::quiz_records`] |
//! | `custom_cases` | [`Store::add_custom_case`], [`Store::custom_cases`], [`Store::delete_custom_case`] |
//! | `settings` | [`Store::setting`], [`Store::settings`], [`Store::set_setting`], [`Store::set_settings`], [`Store::delete_setting`], [`Store::blind`], [`Store::remember_place`], [`Store::timer_on_typing`], [`Store::folded_sections`], [`Store::open_decks`], [`Store::record_agent_use`], [`Store::last_agent_use`] |
//! | `problems`, `problem_topics`, `problems_fts` (index) | [`Store::replace_index`], [`Store::problem`], [`Store::problems`], [`Store::search_titles`] |
//! | `wiki_pages` (index) | [`Store::replace_wiki_index`], [`Store::search_wiki`] |
//! | the index joined with `progress` and `submissions` | [`Catalog::search`](crate::catalog::Catalog::search) |
//!
//! The `sets` and `set_items` tables stay in the migrations (version 3) and in backups, so going
//! back to 0.4 loses nothing; nothing in this build reads or writes them.
//!
//! The user tables are migrated ([`migrations`]); the index tables are recreated when missing
//! (`index`); backups are in [`backup`]. See `docs/architecture/core.md`.

use std::path::PathBuf;
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant};

use rusqlite::{Connection, ErrorCode, Transaction, TransactionBehavior};

/// A Rust enum stored as one of a fixed set of `TEXT` values.
macro_rules! text_enum {
    ($(#[$meta:meta])* $name:ident { $($(#[$vmeta:meta])* $variant:ident => $text:literal),+ $(,)? }) => {
        $(#[$meta])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
        pub enum $name {
            $($(#[$vmeta])* $variant),+
        }

        impl $name {
            /// Every value.
            pub const ALL: &[Self] = &[$(Self::$variant),+];

            /// The text stored in the database.
            pub const fn as_str(self) -> &'static str {
                match self {
                    $(Self::$variant => $text),+
                }
            }

            /// The value stored as `text`.
            pub fn parse(text: &str) -> Option<Self> {
                match text {
                    $($text => Some(Self::$variant),)+
                    _ => None,
                }
            }
        }

        impl ::rusqlite::ToSql for $name {
            fn to_sql(&self) -> ::rusqlite::Result<::rusqlite::types::ToSqlOutput<'_>> {
                Ok(self.as_str().into())
            }
        }

        impl ::rusqlite::types::FromSql for $name {
            fn column_result(
                value: ::rusqlite::types::ValueRef<'_>,
            ) -> ::rusqlite::types::FromSqlResult<Self> {
                let text = value.as_str()?;
                Self::parse(text).ok_or_else(|| {
                    ::rusqlite::types::FromSqlError::Other(
                        format!("unknown {} {text:?}", stringify!($name)).into(),
                    )
                })
            }
        }
    };
}

mod agents;
pub mod backup;
mod blind;
mod cards;
pub mod clock;
mod custom_cases;
mod drafts;
mod error;
mod folds;
mod index;
mod lesson_reads;
pub mod migrations;
mod not_run;
mod paths;
mod place;
mod progress;
mod quiz_attempts;
mod reset;
mod restore;
mod reviews;
mod search;
mod settings;
mod stats;
mod submissions;
mod timer;
mod wiki;

pub use agents::{AGENT_TEXT_LIMIT, AGENT_USE_SETTING, AgentUse};
pub use blind::BLIND_SETTING;
pub(crate) use blind::HiddenTopics;
pub use cards::{CardAnswer, CardSessionRow};
pub use clock::{Clock, Date, ManualClock, SystemClock};
pub use custom_cases::{CaseOrigin, CustomCase, NewCustomCase};
pub use drafts::{Draft, Worked};
pub use error::{Result, StoreError};
pub use folds::{FOLDED_SECTIONS_SETTING, OPEN_DECKS_SETTING, OPEN_TOPICS_SETTING};
pub use index::{Difficulty, IndexProblem};
pub use migrations::LATEST_VERSION;
pub use not_run::NotRun;
pub use paths::DataDir;
pub use place::REMEMBER_PLACE_SETTING;
pub use progress::{Progress, Status};
pub use quiz_attempts::{PASS_PERCENT, QuizAttempt, QuizRecord, passes};
pub use reset::{KEPT as KEPT_ON_RESET, Reset};
pub use restore::Restored;
pub use reviews::{
    AttemptEvent, DateChoice, DateSet, Happened, Moment, ReviewHistory, StartedReview, Submitted,
};
pub use search::{ProblemSummary, SearchQuery, Sort};
pub use stats::{StatsInput, StatsProblem, StatsSubmission};
pub use submissions::{
    CaseResult, MAX_SOLVE_TIME_SECONDS, Mode, NewSubmission, SolveTime, Submission,
};
pub use timer::TIMER_ON_TYPING_SETTING;
pub use wiki::WikiSummary;

pub(crate) use search::fold;

/// How long a write waits for another connection's write lock before failing.
const BUSY_TIMEOUT: Duration = Duration::from_secs(10);

/// Run `op` again while SQLite says the database is busy or locked, for up to [`BUSY_TIMEOUT`].
/// For the statements SQLite's busy handler does not cover, such as switching to WAL: when
/// several connections open a new database at once, all but one get `SQLITE_BUSY` at once.
fn retry_while_busy<T>(mut op: impl FnMut() -> rusqlite::Result<T>) -> rusqlite::Result<T> {
    let deadline = Instant::now() + BUSY_TIMEOUT;
    loop {
        match op() {
            Err(rusqlite::Error::SqliteFailure(e, _))
                if matches!(e.code, ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked)
                    && Instant::now() < deadline =>
            {
                thread::sleep(Duration::from_millis(10));
            }
            other => return other,
        }
    }
}

/// What opening the store did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenReport {
    /// The schema version found; 0 for a new database.
    pub from_version: i64,
    /// The schema version now, always [`LATEST_VERSION`].
    pub to_version: i64,
    /// The copy written before migrating an existing database.
    pub pre_migration_backup: Option<PathBuf>,
    /// The index tables were missing or stale and are now empty: the catalog must refill them.
    pub index_recreated: bool,
    /// SQLite's journal mode: `wal`, unless the file system cannot do WAL.
    pub journal_mode: String,
}

/// An open `morecode.db`. One connection: `Send`, not `Sync`. Share it behind a mutex, or open
/// one store per thread (WAL lets readers and a writer work at the same time).
pub struct Store {
    conn: Connection,
    dir: DataDir,
    clock: Arc<dyn Clock>,
    report: OpenReport,
}

impl std::fmt::Debug for Store {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("Store")
            .field("dir", &self.dir)
            .field("report", &self.report)
            .finish_non_exhaustive()
    }
}

impl Store {
    /// Open the store in `dir` with the real clock. See [`Store::open_with_clock`].
    pub fn open(dir: DataDir) -> Result<Self> {
        Self::open_with_clock(dir, Arc::new(SystemClock))
    }

    /// Open, creating the directory and the database if needed, and bring the schema up to date:
    ///
    /// 1. refuse a database newer than [`LATEST_VERSION`] without changing it;
    /// 2. switch to WAL, `synchronous = FULL`;
    /// 3. back up an existing database that needs migrating, then migrate it in one transaction,
    ///    with foreign keys off and checked before commit (see [`migrations`]);
    /// 4. turn foreign keys on;
    /// 5. recreate the index tables if any is missing or stale.
    ///
    /// Every timestamp the store writes comes from `clock`.
    pub fn open_with_clock(dir: DataDir, clock: Arc<dyn Clock>) -> Result<Self> {
        paths::create_private_dir(dir.root())?;
        let path = dir.db_path();
        let conn = Connection::open(&path)?;
        conn.busy_timeout(BUSY_TIMEOUT)?;

        let found = migrations::user_version(&conn)?;
        migrations::refuse_newer(found, &path)?;

        let journal_mode: String = retry_while_busy(|| {
            conn.pragma_update_and_check(None, "journal_mode", "WAL", |row| row.get(0))
        })?;
        conn.pragma_update(None, "synchronous", "FULL")?;

        let pre_migration_backup = if found > 0 && found < LATEST_VERSION {
            Some(backup::before_migration(
                &conn,
                &dir,
                found,
                clock.now_ms(),
            )?)
        } else {
            None
        };
        let from_version = migrations::migrate(&conn, &path)?;
        conn.pragma_update(None, "foreign_keys", true)?;
        let index_recreated = index::ensure(&conn)?;

        Ok(Self {
            conn,
            dir,
            clock,
            report: OpenReport {
                from_version,
                to_version: LATEST_VERSION,
                pre_migration_backup,
                index_recreated,
                journal_mode: journal_mode.to_ascii_lowercase(),
            },
        })
    }

    /// What opening did.
    pub fn open_report(&self) -> &OpenReport {
        &self.report
    }

    /// The data directory.
    pub fn data_dir(&self) -> &DataDir {
        &self.dir
    }

    fn now_ms(&self) -> i64 {
        self.clock.now_ms()
    }

    /// A write transaction that takes the lock up front, so it waits instead of failing midway.
    fn write(&self) -> Result<Transaction<'_>> {
        Ok(Transaction::new_unchecked(
            &self.conn,
            TransactionBehavior::Immediate,
        )?)
    }
}
