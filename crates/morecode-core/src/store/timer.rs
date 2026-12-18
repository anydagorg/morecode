//! Whether the solve timer starts by itself on the first change to the code. The timer is the UI's
//! (it counts in the browser); the server only keeps the switch, so that the app, the command line
//! and the MCP tools all read and change the same one.

use super::Store;
use super::error::Result;

/// The setting's key; its value is `true` or `false`.
pub const TIMER_ON_TYPING_SETTING: &str = "timer_on_typing";

impl Store {
    /// Whether the timer starts on the first change to the code of a problem; on by default, and on
    /// again for a value that is not `true` or `false`.
    pub fn timer_on_typing(&self) -> Result<bool> {
        Ok(self
            .setting(TIMER_ON_TYPING_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or(true))
    }
}
