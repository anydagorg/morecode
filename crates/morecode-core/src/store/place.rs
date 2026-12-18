//! Whether the app opens where the user left off. The places themselves are the UI's (kept in the
//! browser, as the split sizes and the theme are); the server only keeps the switch, so that the
//! app, the command line and the MCP tools all read and change the same one.

use super::Store;
use super::error::Result;

/// The setting's key; its value is `true` or `false`.
pub const REMEMBER_PLACE_SETTING: &str = "remember_place";

impl Store {
    /// Whether the user wants each tab to open where it was left after a restart; on by default,
    /// and on again for a value that is not `true` or `false`.
    pub fn remember_place(&self) -> Result<bool> {
        Ok(self
            .setting(REMEMBER_PLACE_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or(true))
    }
}
