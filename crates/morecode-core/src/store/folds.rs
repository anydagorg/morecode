//! Which sidebar sections are folded. The sidebar is the UI's; the server only keeps the list, so
//! that it follows the user's data (settings are kept by a reset and travel in a backup) and the
//! app, the command line and the MCP tools all read and change the same one.

use super::Store;
use super::error::Result;

/// The setting's key; its value is a JSON array of subject ids, such as `["system-design"]`.
pub const FOLDED_SECTIONS_SETTING: &str = "folded_sections";

impl Store {
    /// The ids of the sections the user has folded, in the order they were folded; none by
    /// default, and none again for a value that is not an array of strings. Which ids are subjects
    /// is for the caller to say.
    pub fn folded_sections(&self) -> Result<Vec<String>> {
        Ok(self
            .setting(FOLDED_SECTIONS_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or_default())
    }
}
