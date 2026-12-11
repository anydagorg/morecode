//! `settings`: one JSON value per key. Which keys exist, and the limits on their values, belong
//! to the settings feature; this is storage only.

use rusqlite::{OptionalExtension, params};

use super::Store;
use super::error::{Result, StoreError};

impl Store {
    /// The JSON value of `key`.
    pub fn setting(&self, key: &str) -> Result<Option<String>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT value FROM settings WHERE key = ?1")?;
        Ok(stmt.query_row([key], |row| row.get(0)).optional()?)
    }

    /// The value of `key` and when it was last written, in milliseconds since the Unix epoch.
    pub fn setting_with_time(&self, key: &str) -> Result<Option<(String, i64)>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT value, updated_at FROM settings WHERE key = ?1")?;
        Ok(stmt
            .query_row([key], |row| Ok((row.get(0)?, row.get(1)?)))
            .optional()?)
    }

    /// Every setting, by key.
    pub fn settings(&self) -> Result<Vec<(String, String)>> {
        let mut stmt = self
            .conn
            .prepare_cached("SELECT key, value FROM settings ORDER BY key")?;
        let rows = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// Set `key` to the JSON `value`. A value that is not one whole JSON value is refused
    /// ([`StoreError::Invalid`]) and nothing is written.
    pub fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        if serde_json::from_str::<serde_json::Value>(value).is_err() {
            return Err(StoreError::Invalid {
                field: "value",
                reason: "must be one JSON value",
            });
        }
        let mut stmt = self.conn.prepare_cached(
            "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
        )?;
        stmt.execute(params![key, value, self.now_ms()])?;
        Ok(())
    }

    /// Set several keys at once, in one transaction: either every value is written or none is.
    /// A value that is not one whole JSON value is refused ([`StoreError::Invalid`]) before
    /// anything is written.
    pub fn set_settings(&self, values: &[(&str, &str)]) -> Result<()> {
        self.write_settings(None, values)
    }

    /// [`set_settings`](Self::set_settings), after removing every key that starts with
    /// `prefix`, in the same transaction.
    pub fn set_settings_replacing(&self, prefix: &str, values: &[(&str, &str)]) -> Result<()> {
        self.write_settings(Some(prefix), values)
    }

    fn write_settings(&self, replaced: Option<&str>, values: &[(&str, &str)]) -> Result<()> {
        if values
            .iter()
            .any(|(_, value)| serde_json::from_str::<serde_json::Value>(value).is_err())
        {
            return Err(StoreError::Invalid {
                field: "value",
                reason: "must be one JSON value",
            });
        }
        let now = self.now_ms();
        let tx = self.write()?;
        if let Some(prefix) = replaced {
            tx.execute(
                "DELETE FROM settings WHERE substr(key, 1, length(?1)) = ?1",
                [prefix],
            )?;
        }
        {
            let mut stmt = tx.prepare_cached(
                "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
            )?;
            for (key, value) in values {
                stmt.execute(params![key, value, now])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// Remove `key`; returns whether it was set.
    pub fn delete_setting(&self, key: &str) -> Result<bool> {
        let mut stmt = self
            .conn
            .prepare_cached("DELETE FROM settings WHERE key = ?1")?;
        Ok(stmt.execute([key])? > 0)
    }
}

#[cfg(test)]
mod tests {
    use crate::store::{DataDir, Store, StoreError};

    #[test]
    fn set_settings_writes_every_value_or_none() {
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path())).unwrap();
        store.set_setting("workers", "1").unwrap();

        // A value that is not JSON: refused before anything is written.
        let refused = store.set_settings(&[("workers", "2"), ("memory_budget_mb", "lots")]);
        assert!(matches!(refused, Err(StoreError::Invalid { .. })));
        assert_eq!(store.setting("workers").unwrap().as_deref(), Some("1"));
        assert_eq!(store.setting("memory_budget_mb").unwrap(), None);

        // The second write fails inside the transaction: the first is rolled back.
        store
            .conn
            .execute_batch(
                "CREATE TEMP TRIGGER refuse_budget BEFORE INSERT ON main.settings \
                 WHEN NEW.key = 'memory_budget_mb' BEGIN SELECT RAISE(ABORT, 'refused'); END;",
            )
            .unwrap();
        assert!(
            store
                .set_settings(&[("workers", "2"), ("memory_budget_mb", "512")])
                .is_err()
        );
        assert_eq!(store.setting("workers").unwrap().as_deref(), Some("1"));
        assert_eq!(store.setting("memory_budget_mb").unwrap(), None);

        store
            .conn
            .execute_batch("DROP TRIGGER refuse_budget;")
            .unwrap();
        store
            .set_settings(&[("workers", "2"), ("memory_budget_mb", "512")])
            .unwrap();
        assert_eq!(store.setting("workers").unwrap().as_deref(), Some("2"));
        assert_eq!(
            store.setting("memory_budget_mb").unwrap().as_deref(),
            Some("512")
        );
    }
}
