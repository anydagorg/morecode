//! Which sidebar sections are folded, and which decks of Cards & quizzes (P5) and topics of Learn
//! (C6) are open into their parts. The screens are the UI's; the server only keeps the lists, so that they follow the user's
//! data (settings are kept by a reset and travel in a backup) and the app, the command line and the
//! MCP tools all read and change the same ones.

use super::Store;
use super::error::Result;

/// The setting's key; its value is a JSON array of subject ids, such as `["system-design"]`.
pub const FOLDED_SECTIONS_SETTING: &str = "folded_sections";

/// The setting's key; its value is a JSON array of decks, each as `<subject>/<topic slug>`, such
/// as `["system-design/foundations"]`.
pub const OPEN_DECKS_SETTING: &str = "open_decks";

/// The setting's key; its value is a JSON array of topics, each as `<subject>/<topic slug>`, such
/// as `["system-design/foundations"]`.
pub const OPEN_TOPICS_SETTING: &str = "open_topics";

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

    /// The decks the user has open into their parts on Cards & quizzes, each as `<subject>/<topic
    /// slug>`, in the order they were opened; none by default, and none again for a value that is
    /// not an array of strings. Which are decks is for the caller to say.
    pub fn open_decks(&self) -> Result<Vec<String>> {
        Ok(self
            .setting(OPEN_DECKS_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or_default())
    }

    /// The topics the user has open into their parts on Learn, each as `<subject>/<topic slug>`, in
    /// the order they were opened. None (not an empty list) until the user has opened or folded
    /// one, as Learn then opens the current topic, and none again for a value that is not an array
    /// of strings. Which are topics is for the caller to say.
    pub fn open_topics(&self) -> Result<Option<Vec<String>>> {
        Ok(self
            .setting(OPEN_TOPICS_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok()))
    }
}
