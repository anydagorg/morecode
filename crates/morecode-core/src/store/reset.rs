//! Clearing all progress, after a copy of what is there.
//!
//! In one write transaction on the live database, after a copy of the data as it is to
//! `backups/morecode-before-reset-YYYY-MM-DD-HHMMSS.db` (made the way a restore's is, and kept the
//! same way: never deleted automatically, and a [restore](super::restore) of it brings everything
//! back), every user table is emptied but those in [`KEPT`]. The app is then as on a first start
//! with the same packs and the same settings.
//!
//! The tables come from the migrations, as a restore's do, so a table added later is cleared with
//! no change here unless it is named in [`KEPT`]. Their ids are not reset: they only grow, so a
//! number a submission had is never given to another.

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use super::Store;
use super::error::Result;
use super::restore::{quoted, user_tables};

/// The user tables that [`Store::reset_progress`] leaves as they are: what the person set up and
/// made, not what they did. Tables named here that a build does not have are ignored.
pub const KEPT: &[&str] = &["settings", "sets", "set_items"];

/// What a reset did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reset {
    /// The copy of the data as it was just before.
    pub before_reset: PathBuf,
    /// How many rows were removed from each user table that was cleared, by table.
    pub cleared: BTreeMap<String, u64>,
}

impl Store {
    /// Clear every user table but those in [`KEPT`], after copying the data as it is. See the
    /// [module](self); on any error nothing was changed.
    pub fn reset_progress(&self) -> Result<Reset> {
        let tables = user_tables()?;
        let (tx, before_reset) = self.copy_then_lock("before-reset")?;
        let cleared = (|| -> Result<BTreeMap<String, u64>> {
            // Checked once, at the end, when every table is empty.
            tx.pragma_update(None, "defer_foreign_keys", true)?;
            let mut cleared = BTreeMap::new();
            for (name, _) in tables
                .iter()
                .rev()
                .filter(|(name, _)| !KEPT.contains(&name.as_str()))
            {
                let removed = tx.execute(&format!("DELETE FROM main.{}", quoted(name)), [])?;
                cleared.insert(name.clone(), removed as u64);
            }
            tx.commit()?;
            Ok(cleared)
        })();
        match cleared {
            Ok(cleared) => Ok(Reset {
                before_reset,
                cleared,
            }),
            Err(error) => {
                // Nothing changed, so the copy is the data as it still is.
                let _ = fs::remove_file(&before_reset);
                Err(error)
            }
        }
    }
}
