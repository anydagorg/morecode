//! A hash ring: servers at their places on a circle, and keys that walk clockwise to them.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::visual::{Found, Mark};

const SIZE: RangeInclusive<u32> = 2..=1_000_000;
const NODES: RangeInclusive<usize> = 1..=24;
/// With more, a server is a small box with no place written beside it.
const LARGE_NODES: usize = 8;
const ARCS: usize = 8;
const KEYS: usize = 4;
const TITLE: usize = 12;
const NOTE: usize = 20;

/// The places are from 0 at the top to `size`, clockwise. The key of a server in `marks` is its `id`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RingPicture {
    pub size: u32,
    pub nodes: Vec<RingNode>,
    #[serde(default)]
    pub keys: Vec<RingKey>,
    /// Stretches of the circle in the colour of a mark.
    #[serde(default)]
    pub arcs: Vec<RingArc>,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    /// The servers that failed, crossed through.
    #[serde(default)]
    pub gone: Vec<String>,
    /// The servers that are not there yet.
    #[serde(default)]
    pub hidden: Vec<String>,
    /// Written large in the middle, and `note` under it.
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RingNode {
    pub id: String,
    /// Written in its box: `2`. Two may have the same one, as the places of one server do.
    pub name: String,
    pub at: u32,
}

/// A key at its place. With `to` it first walks there, clockwise.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RingKey {
    pub at: u32,
    #[serde(default)]
    pub to: Option<u32>,
}

/// Clockwise, past the top where `to` is before `from`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RingArc {
    pub from: u32,
    pub to: u32,
    pub mark: Mark,
}

impl RingPicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        self.size == other.size && self.nodes == other.nodes
    }

    pub(super) fn check(&self, found: &mut Found) {
        if !SIZE.contains(&self.size) {
            found.say(format!(
                "size is {}, expected {} to {}",
                self.size,
                SIZE.start(),
                SIZE.end()
            ));
            return;
        }
        found.count("nodes", "node", self.nodes.len(), &NODES);
        let many = self.nodes.len() > LARGE_NODES;
        let mut ids = BTreeSet::new();
        for node in &self.nodes {
            found.text("a node's id", &node.id, 2 * NOTE);
            found.text("a node's name", &node.name, if many { 2 } else { 3 });
            if !ids.insert(node.id.clone()) {
                found.say(format!("two nodes have the id `{}`", node.id));
            }
        }
        self.check_places(found, many);
        for (what, all, most) in [
            ("arcs", self.arcs.len(), ARCS),
            ("keys", self.keys.len(), KEYS),
        ] {
            if all > most {
                found.say(format!("has over {most} {what}"));
            }
        }
        found.marks(&self.marks, &ids);
        for (what, named) in [("gone", &self.gone), ("hidden", &self.hidden)] {
            for id in named {
                found.known(what, id, &ids);
            }
        }
        if let Some(title) = &self.title {
            found.text("title", title, TITLE);
        }
        if let Some(note) = &self.note {
            found.text("note", note, NOTE);
        }
    }

    fn check_places(&self, found: &mut Found, many: bool) {
        let nodes = self.nodes.iter().map(|node| node.at);
        let keys = self.keys.iter().flat_map(|key| [Some(key.at), key.to]);
        let arcs = self.arcs.iter().flat_map(|arc| [arc.from, arc.to]);
        for at in nodes.chain(keys.flatten()).chain(arcs) {
            if at >= self.size {
                found.say(format!(
                    "{at} is no place on the ring; they are 0 to {}",
                    self.size - 1
                ));
            }
        }
        let still = self.keys.iter().any(|key| key.to == Some(key.at));
        if still || self.arcs.iter().any(|arc| arc.from == arc.to) {
            found.say("a key or an arc ends where it begins".to_owned());
        }
        // The boxes of two neighbours, on the smallest ring there is.
        let least = f64::from(self.size) * if many { 0.035 } else { 0.06 };
        let mut places: Vec<u32> = self.nodes.iter().map(|node| node.at).collect();
        places.sort_unstable();
        let around = places.first().map(|first| first.saturating_add(self.size));
        let after = places.iter().copied().skip(1).chain(around);
        for (one, next) in places.iter().copied().zip(after) {
            if places.len() > 1 && f64::from(next.saturating_sub(one)) < least {
                found.say(format!(
                    "the nodes at {one} and {} are drawn over each other; leave {} between them",
                    next % self.size,
                    least.ceil()
                ));
            }
        }
    }
}
