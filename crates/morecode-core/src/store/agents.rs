//! The last use of MoreCode by an agent: which MCP client, which tool and when. Only the latest is
//! kept, as one value of `settings`, not a log.

use serde::{Deserialize, Serialize};

use super::Store;
use super::error::Result;

/// The `settings` key the last use is kept under.
pub const AGENT_USE_SETTING: &str = "agent_last_use";

/// The longest client name or tool name kept, in characters; the rest is cut.
pub const AGENT_TEXT_LIMIT: usize = 100;

/// One call of a tool by an MCP client.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AgentUse {
    /// The name the client gave in MCP's `initialize`, such as `claude-code`.
    pub client: String,
    /// The tool it called, such as `list_problems`.
    pub tool: String,
    /// When, in milliseconds since the Unix epoch.
    pub at: i64,
}

/// `text` as it is kept: no control characters, no space at either end, at most
/// [`AGENT_TEXT_LIMIT`] characters.
fn kept(text: &str) -> String {
    let clean: String = text.chars().filter(|c| !c.is_control()).collect();
    let cut: String = clean.trim().chars().take(AGENT_TEXT_LIMIT).collect();
    cut.trim_end().to_owned()
}

impl Store {
    /// Records that `client` called `tool` now, in place of the use before.
    pub fn record_agent_use(&self, client: &str, tool: &str) -> Result<AgentUse> {
        let used = AgentUse {
            client: kept(client),
            tool: kept(tool),
            at: self.now_ms(),
        };
        let value = serde_json::to_string(&used).expect("plain strings and a number");
        self.set_setting(AGENT_USE_SETTING, &value)?;
        Ok(used)
    }

    /// The last use by an agent, or `None` when none has used MoreCode (or what is kept is not
    /// one, as after a hand edit).
    pub fn last_agent_use(&self) -> Result<Option<AgentUse>> {
        Ok(self
            .setting(AGENT_USE_SETTING)?
            .and_then(|value| serde_json::from_str(&value).ok()))
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use proptest::prelude::*;

    use super::*;
    use crate::store::{DataDir, ManualClock};

    fn store_at(clock: &Arc<ManualClock>) -> (tempfile::TempDir, Store) {
        let tmp = tempfile::TempDir::new().unwrap();
        let store = Store::open_with_clock(DataDir::new(tmp.path()), clock.clone()).unwrap();
        (tmp, store)
    }

    #[test]
    fn only_the_latest_use_is_kept_and_it_outlives_the_connection() {
        let clock = Arc::new(ManualClock::new(1_000));
        let (tmp, store) = store_at(&clock);
        assert_eq!(store.last_agent_use().unwrap(), None);

        store
            .record_agent_use("claude-code", "list_problems")
            .unwrap();
        clock.set(2_000);
        store
            .record_agent_use("opencode", "submit_solution")
            .unwrap();

        let latest = AgentUse {
            client: "opencode".into(),
            tool: "submit_solution".into(),
            at: 2_000,
        };
        assert_eq!(store.last_agent_use().unwrap(), Some(latest.clone()));
        drop(store);
        let again = Store::open_with_clock(DataDir::new(tmp.path()), clock).unwrap();
        assert_eq!(again.last_agent_use().unwrap(), Some(latest));
    }

    #[test]
    fn a_kept_value_that_is_not_a_use_reads_as_none() {
        let clock = Arc::new(ManualClock::new(0));
        let (_tmp, store) = store_at(&clock);
        store.set_setting(AGENT_USE_SETTING, "\"claude\"").unwrap();

        assert_eq!(store.last_agent_use().unwrap(), None);
    }

    proptest! {
        #[test]
        fn a_name_is_kept_short_and_without_control_characters(
            client in ".{0,300}",
            tool in "\\PC{0,300}",
        ) {
            let clock = Arc::new(ManualClock::new(5));
            let (_tmp, store) = store_at(&clock);

            let used = store.record_agent_use(&client, &tool).unwrap();

            for (given, kept) in [(&client, &used.client), (&tool, &used.tool)] {
                prop_assert!(kept.chars().count() <= AGENT_TEXT_LIMIT);
                prop_assert!(!kept.chars().any(char::is_control));
                prop_assert_eq!(kept.trim(), kept.as_str());
                let clean: String = given.chars().filter(|c| !c.is_control()).collect();
                prop_assert!(clean.trim().starts_with(kept.as_str()));
            }
            prop_assert_eq!(store.last_agent_use().unwrap(), Some(used));
        }
    }
}
