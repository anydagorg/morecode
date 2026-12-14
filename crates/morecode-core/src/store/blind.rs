//! Blind practice: whether a problem's topics are hidden. This is the one place that decides it;
//! every door follows what it says ([`ProblemSummary::topics_hidden`](super::ProblemSummary)).

use super::Store;
use super::error::Result;
use super::progress::Status;

/// The setting's key; its value is `true` or `false`.
pub const BLIND_SETTING: &str = "blind";

/// The rule, with what it needs from the store read once for a whole list.
#[derive(Debug, Clone, Copy)]
pub(crate) struct HiddenTopics {
    blind: bool,
}

impl HiddenTopics {
    pub(crate) fn read(store: &Store) -> Result<Self> {
        Ok(Self {
            blind: store.blind()?,
        })
    }

    /// Hidden until the problem is solved.
    pub(crate) fn hides(self, status: Status) -> bool {
        self.blind && status != Status::Solved
    }
}

impl Store {
    /// Whether the user asked to hide the topics of problems that are not solved; off by default.
    pub fn blind(&self) -> Result<bool> {
        Ok(self
            .setting(BLIND_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok())
            .unwrap_or(false))
    }
}
