//! Blind practice: whether a problem's topics are hidden. This is the one place that decides it;
//! every door follows what it says ([`ProblemSummary::topics_hidden`](super::ProblemSummary)).

use std::collections::HashSet;

use super::Store;
use super::error::Result;
use super::progress::Status;

/// The setting's key; its value is `true` or `false`.
pub const BLIND_SETTING: &str = "blind";

/// The rule, with what it needs from the store read once for a whole list.
#[derive(Debug, Clone)]
pub(crate) struct HiddenTopics {
    blind: bool,
    /// The problems whose day of [review](crate::reviews) has come: they count as not solved. Read
    /// only while topics are hidden.
    due: HashSet<String>,
}

impl HiddenTopics {
    pub(crate) fn read(store: &Store) -> Result<Self> {
        let blind = store.blind()?;
        let due = if blind {
            crate::reviews::due(store)?
        } else {
            HashSet::new()
        };
        Ok(Self { blind, due })
    }

    /// Hidden until the problem is solved, and again from the day it comes back for review until
    /// it is solved again.
    pub(crate) fn hides(&self, slug: &str, status: Status) -> bool {
        self.blind && (status != Status::Solved || self.due.contains(slug))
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
