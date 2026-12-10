//! The daily backup of the user data, kept up to date while the server runs, and what the server's
//! log says about the store. The copy itself is [`Store::daily_backup`].
//!
//! [`Store::daily_backup`]: morecode_core::store::Store::daily_backup

use std::fmt;
use std::io::{self, Write};
use std::time::Duration;

use morecode_core::store::{OpenReport, StoreError};

use crate::AppState;

/// One line of the server's log. Whoever started the server may not be reading: that stops
/// nothing.
fn log(line: fmt::Arguments<'_>) {
    let _ = writeln!(io::stderr(), "morecode: {line}");
}

pub(crate) fn log_opened(report: &OpenReport) {
    log(format_args!("{}", opened(report)));
}

fn opened(report: &OpenReport) -> String {
    let OpenReport {
        from_version,
        to_version,
        pre_migration_backup,
        index_recreated,
        journal_mode,
    } = report;
    let schema = match *from_version {
        0 => format!("new, at schema version {to_version}"),
        from if from == *to_version => format!("at schema version {to_version}"),
        from => format!("migrated from schema version {from} to {to_version}"),
    };
    let copy = pre_migration_backup
        .as_ref()
        .map_or_else(String::new, |at| {
            format!(", copied first to {}", at.display())
        });
    let index = if *index_recreated {
        "recreated"
    } else {
        "kept"
    };
    format!("opened the database: {schema}{copy}; index {index}; journal mode {journal_mode}")
}

/// Removes what crashed backups left, then makes sure today's backup exists, now and every
/// `check` after. A failure is a warning: the server carries on, and the next check tries again.
///
/// Never returns; the server aborts it as it stops.
pub(crate) async fn keep(state: AppState, check: Duration) {
    attempt(&state, "remove old partial backups", |state| {
        for path in state.stores.with(|store| store.remove_stale_partials())?? {
            log(format_args!(
                "removed {}, left by a backup that did not finish",
                path.display()
            ));
        }
        Ok(())
    })
    .await;
    loop {
        attempt(&state, "back up your data", |state| {
            if let Some(path) = state.stores.with(|store| store.daily_backup())?? {
                log(format_args!("backed up your data to {}", path.display()));
            }
            Ok(())
        })
        .await;
        tokio::time::sleep(check).await;
    }
}

/// Runs `work` on the blocking pool and logs why it failed, if it did.
async fn attempt(
    state: &AppState,
    what: &str,
    work: impl FnOnce(&AppState) -> Result<(), StoreError> + Send + 'static,
) {
    let state = state.clone();
    let failure = match tokio::task::spawn_blocking(move || work(&state)).await {
        Ok(Ok(())) => return,
        Ok(Err(error)) => error.to_string(),
        Err(panic) => panic.to_string(),
    };
    log(format_args!("warning: could not {what}: {failure}"));
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use super::*;

    #[test]
    fn the_log_says_what_opening_did() {
        let mut report = OpenReport {
            from_version: 0,
            to_version: 2,
            pre_migration_backup: None,
            index_recreated: true,
            journal_mode: "wal".to_owned(),
        };
        assert_eq!(
            opened(&report),
            "opened the database: new, at schema version 2; index recreated; journal mode wal"
        );

        report.from_version = 1;
        report.pre_migration_backup = Some(PathBuf::from("/d/backups/before.db"));
        report.index_recreated = false;
        assert_eq!(
            opened(&report),
            "opened the database: migrated from schema version 1 to 2, copied first to \
             /d/backups/before.db; index kept; journal mode wal"
        );

        report.from_version = 2;
        report.pre_migration_backup = None;
        assert_eq!(
            opened(&report),
            "opened the database: at schema version 2; index kept; journal mode wal"
        );
    }
}
