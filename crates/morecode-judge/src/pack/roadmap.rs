//! `roadmaps/<id>.toml`: a graph of topics, each naming the topics that come before it.

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::ROADMAPS_DIR;
use super::load::{Diagnostic, toml_reason};
use super::manifest::is_slug;

/// The contents of one `roadmaps/<id>.toml`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Roadmap {
    /// What the roadmap is called (`NeetCode Roadmap`).
    pub title: String,
    /// A sentence about it.
    pub description: String,
    /// The topics, in the order to learn them: the learning path's order, and the order within a
    /// layer. None comes before a topic it comes after.
    pub topics: Vec<RoadmapTopic>,
}

/// One topic of a roadmap.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RoadmapTopic {
    /// The topic, exactly as problems name it in `meta.toml`'s `topics`.
    pub name: String,
    /// The names of the topics to know first.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub after: Vec<String>,
    /// The group of the learning path it is in (`Core patterns`). Either every topic has one or
    /// none does, and the topics of one group follow each other in the file.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
}

/// A valid roadmap of a pack.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RoadmapFile {
    /// The file's name without `.toml` (`neetcode`).
    pub id: String,
    /// The file's contents.
    pub roadmap: Roadmap,
}

impl Roadmap {
    /// Parses a roadmap file's text. Unknown keys are an error.
    pub fn parse(text: &str) -> Result<Roadmap, toml::de::Error> {
        toml::from_str(text)
    }

    /// Every rule this roadmap breaks, as reasons; empty when it is valid.
    pub fn errors(&self) -> Vec<String> {
        let mut errors = self.graph_errors();
        // The path's rules say little about a graph that is broken already.
        if errors.is_empty() {
            errors.extend(self.path_errors());
        }
        errors
    }

    /// The rules of the graph itself: names, prerequisites and no cycle.
    fn graph_errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.title.trim().is_empty() {
            errors.push("title is empty".to_owned());
        }
        if self.topics.is_empty() {
            errors.push("has no topics".to_owned());
        }
        let mut repeated = false;
        for (i, topic) in self.topics.iter().enumerate() {
            let name = &topic.name;
            if name.trim().is_empty() {
                errors.push("a topic has an empty name".to_owned());
            }
            if self.topics[..i].iter().any(|t| &t.name == name) {
                errors.push(format!("topic `{name}` is listed twice"));
                repeated = true;
            }
            for (j, before) in topic.after.iter().enumerate() {
                if topic.after[..j].contains(before) {
                    errors.push(format!("topic `{name}` lists `{before}` twice in `after`"));
                } else if !self.topics.iter().any(|t| &t.name == before) {
                    errors.push(format!(
                        "topic `{name}` comes after `{before}`, which is not a topic of this roadmap"
                    ));
                }
            }
        }
        // With a repeated name, which topic a prerequisite means is anyone's guess.
        if !repeated && let Err(cycle) = self.layers() {
            errors.push(format!("the topics form a cycle: {}", cycle.join(" → ")));
        }
        errors
    }

    /// The rules of the learning path the file's order makes: no topic is listed before one it
    /// comes after, and the groups are all or none, each in one run. The graph is valid.
    fn path_errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        for (i, topic) in self.topics.iter().enumerate() {
            for before in &topic.after {
                if self.topics[i..].iter().any(|t| &t.name == before) {
                    errors.push(format!(
                        "topic `{}` is listed before `{before}`, which it comes after: list the \
                         topics in the order to learn them",
                        topic.name
                    ));
                }
            }
        }
        let grouped = self.topics.iter().filter(|t| t.group.is_some()).count();
        for topic in &self.topics {
            if topic.group.as_deref().is_some_and(|g| g.trim().is_empty()) {
                errors.push(format!("topic `{}` has an empty group", topic.name));
            }
        }
        if grouped != 0 && grouped != self.topics.len() {
            errors.push(
                "some topics have a `group` and some do not: give all of them one".to_owned(),
            );
        } else {
            let mut closed: Vec<&str> = Vec::new();
            let mut open: Option<&str> = None;
            for topic in &self.topics {
                let group = topic.group.as_deref();
                if group != open {
                    if let Some(group) = group
                        && closed.contains(&group)
                    {
                        errors.push(format!(
                            "group `{group}` is split: its topics must follow each other \
                             (`{}` comes after another group started)",
                            topic.name
                        ));
                    }
                    closed.extend(open);
                    open = group;
                }
            }
        }
        errors
    }

    /// The names of the topics in the order to read them one after the other: the file's, but with a
    /// topic waiting until every one it comes after has been read.
    pub fn reading_order(&self) -> Vec<&str> {
        let mut left: Vec<&RoadmapTopic> = self.topics.iter().collect();
        let mut read: BTreeSet<&str> = BTreeSet::new();
        let mut order = Vec::with_capacity(left.len());
        while !left.is_empty() {
            let ready = |topic: &&RoadmapTopic| topic.after.iter().all(|n| read.contains(&**n));
            // A valid roadmap has no cycle, so one is always ready.
            let next = left.remove(left.iter().position(ready).unwrap_or(0));
            read.insert(&next.name);
            order.push(next.name.as_str());
        }
        order
    }

    /// Each topic's layer, in the order of `topics`: the length of the longest path to it from a
    /// topic with no prerequisites. A prerequisite that names no topic is ignored.
    ///
    /// Fails with the names along one cycle, the first one repeated at the end.
    pub fn layers(&self) -> Result<Vec<u32>, Vec<String>> {
        let mut index = BTreeMap::new();
        for (i, topic) in self.topics.iter().enumerate() {
            index.entry(topic.name.as_str()).or_insert(i);
        }
        let before: Vec<Vec<usize>> = self
            .topics
            .iter()
            .map(|t| {
                t.after
                    .iter()
                    .filter_map(|n| index.get(n.as_str()))
                    .copied()
                    .collect()
            })
            .collect();
        let mut after = vec![Vec::new(); self.topics.len()];
        for (i, prerequisites) in before.iter().enumerate() {
            for &p in prerequisites {
                after[p].push(i);
            }
        }
        // A topic is placed once all of its prerequisites are.
        let mut waiting: Vec<usize> = before.iter().map(Vec::len).collect();
        let mut ready: VecDeque<usize> = (0..waiting.len()).filter(|&i| waiting[i] == 0).collect();
        let mut layers = vec![0; self.topics.len()];
        while let Some(placed) = ready.pop_front() {
            for &next in &after[placed] {
                layers[next] = layers[next].max(layers[placed] + 1);
                waiting[next] -= 1;
                if waiting[next] == 0 {
                    ready.push_back(next);
                }
            }
        }
        let Some(stuck) = waiting.iter().position(|&n| n > 0) else {
            return Ok(layers);
        };
        // Every topic left has a prerequisite that is left too, so walking back through them
        // comes round.
        let mut walked = vec![stuck];
        loop {
            let last = walked[walked.len() - 1];
            let back = *before[last]
                .iter()
                .find(|&&p| waiting[p] > 0)
                .expect("a topic left waits for one that is left");
            let seen = walked.iter().position(|&i| i == back);
            walked.push(back);
            if let Some(start) = seen {
                return Err(walked[start..]
                    .iter()
                    .rev()
                    .map(|&i| self.topics[i].name.clone())
                    .collect());
            }
        }
    }
}

/// Reads the optional `roadmaps/` directory of the pack in `root`: every valid roadmap, by id,
/// reporting the others in `diagnostics`.
pub(super) fn load_roadmaps(root: &Path, diagnostics: &mut Vec<Diagnostic>) -> Vec<RoadmapFile> {
    let dir = Path::new(ROADMAPS_DIR);
    let mut report = |path: &Path, reason: String| {
        diagnostics.push(Diagnostic {
            path: path.to_owned(),
            reason,
        });
    };
    let listed = fs::read_dir(root.join(dir)).and_then(|entries| {
        entries
            .map(|entry| entry.map(|entry| entry.file_name()))
            .collect::<io::Result<Vec<_>>>()
    });
    let mut names = match listed {
        Ok(names) => names,
        Err(error) => {
            if error.kind() != io::ErrorKind::NotFound {
                report(dir, format!("cannot read: {error}"));
            }
            return Vec::new();
        }
    };
    names.retain(|name| !name.as_encoded_bytes().starts_with(b"."));
    names.sort();
    let mut roadmaps = Vec::new();
    for name in names {
        let path = dir.join(&name);
        let id = name.to_str().and_then(|n| n.strip_suffix(".toml"));
        // Only a regular file is read: reading a pipe would block.
        let Some(id) = id.filter(|id| is_slug(id) && root.join(&path).is_file()) else {
            report(
                &path,
                "roadmaps/ holds one file per roadmap, `<id>.toml` with a slug as its id"
                    .to_owned(),
            );
            continue;
        };
        let text = match fs::read_to_string(root.join(&path)) {
            Ok(text) => text,
            Err(error) => {
                report(&path, format!("cannot read: {error}"));
                continue;
            }
        };
        match Roadmap::parse(&text) {
            Ok(roadmap) => {
                let errors = roadmap.errors();
                if errors.is_empty() {
                    roadmaps.push(RoadmapFile {
                        id: id.to_owned(),
                        roadmap,
                    });
                }
                for reason in errors {
                    report(&path, reason);
                }
            }
            Err(error) => report(&path, toml_reason(&text, &error, 0)),
        }
    }
    roadmaps
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn roadmap(topics: &[(&str, &[&str])]) -> Roadmap {
        Roadmap {
            title: "A map".into(),
            description: "Of topics.".into(),
            topics: topics
                .iter()
                .map(|(name, after)| RoadmapTopic {
                    name: (*name).into(),
                    after: after.iter().map(|&a| a.into()).collect(),
                    group: None,
                })
                .collect(),
        }
    }

    #[test]
    fn a_layer_is_the_longest_path_from_a_root() {
        let map = roadmap(&[
            ("d", &["a", "c"]),
            ("a", &[]),
            ("b", &["a"]),
            ("c", &["b"]),
            ("e", &[]),
        ]);
        assert!(map.graph_errors().is_empty());
        assert_eq!(map.layers(), Ok(vec![3, 0, 1, 2, 0]));
    }

    #[test]
    fn a_topic_is_read_once_those_before_it_are_and_no_later() {
        let map = roadmap(&[
            ("a", &[]),
            ("d", &["c"]),
            ("b", &["a"]),
            ("c", &["a"]),
            ("e", &[]),
        ]);
        assert_eq!(map.reading_order(), ["a", "b", "c", "d", "e"]);
    }

    #[test]
    fn a_broken_roadmap_says_why() {
        let reasons = |topics: &[(&str, &[&str])]| roadmap(topics).errors();
        assert_eq!(
            reasons(&[("a", &[]), ("b", &["a", "d"]), ("c", &["b"]), ("d", &["c"])]),
            ["the topics form a cycle: b → c → d → b"]
        );
        assert_eq!(
            reasons(&[("a", &["a"])]),
            ["the topics form a cycle: a → a"]
        );
        assert_eq!(
            reasons(&[("a", &["z"])]),
            ["topic `a` comes after `z`, which is not a topic of this roadmap"]
        );
        assert_eq!(
            reasons(&[("a", &[]), ("a", &[])]),
            ["topic `a` is listed twice"]
        );
        assert_eq!(
            reasons(&[("a", &[]), ("b", &["a", "a"])]),
            ["topic `b` lists `a` twice in `after`"]
        );
        assert_eq!(reasons(&[]), ["has no topics"]);
        assert_eq!(reasons(&[(" ", &[])]), ["a topic has an empty name"]);
    }

    fn grouped(topics: &[(&str, &[&str], Option<&str>)]) -> Roadmap {
        let mut map = roadmap(&topics.iter().map(|(n, a, _)| (*n, *a)).collect::<Vec<_>>());
        for (topic, (_, _, group)) in map.topics.iter_mut().zip(topics) {
            topic.group = group.map(str::to_owned);
        }
        map
    }

    #[test]
    fn a_topic_listed_before_one_it_comes_after_says_so() {
        let map = roadmap(&[("a", &["b"]), ("b", &[])]);
        assert_eq!(
            map.errors(),
            [
                "topic `a` is listed before `b`, which it comes after: list the topics in the order \
              to learn them"
            ]
        );
        assert!(roadmap(&[("b", &[]), ("a", &["b"])]).errors().is_empty());
    }

    #[test]
    fn groups_are_all_or_none_and_each_is_one_run() {
        let ok = grouped(&[
            ("a", &[], Some("One")),
            ("b", &["a"], Some("One")),
            ("c", &["b"], Some("Two")),
        ]);
        assert!(ok.errors().is_empty());
        assert!(
            grouped(&[("a", &[], None), ("b", &["a"], None)])
                .errors()
                .is_empty()
        );
        assert_eq!(
            grouped(&[("a", &[], Some("One")), ("b", &["a"], None)]).errors(),
            ["some topics have a `group` and some do not: give all of them one"]
        );
        assert_eq!(
            grouped(&[
                ("a", &[], Some("One")),
                ("b", &["a"], Some("Two")),
                ("c", &["b"], Some("One")),
            ])
            .errors(),
            [
                "group `One` is split: its topics must follow each other (`c` comes after another \
              group started)"
            ]
        );
        assert_eq!(
            grouped(&[("a", &[], Some(" "))]).errors(),
            ["topic `a` has an empty group"]
        );
    }

    /// A graph with no cycle: each topic may come after any of lower rank, and the file lists
    /// them in an order that has nothing to do with the rank.
    fn acyclic() -> impl Strategy<Value = Roadmap> {
        (1_usize..12)
            .prop_flat_map(|n| {
                (
                    proptest::collection::vec(any::<bool>(), n * n),
                    Just((0..n).collect::<Vec<_>>()).prop_shuffle(),
                )
            })
            .prop_map(|(edges, order)| {
                let n = order.len();
                let topics = order
                    .iter()
                    .map(|&rank| RoadmapTopic {
                        name: format!("t{rank}"),
                        after: (0..rank)
                            .filter(|before| edges[rank * n + before])
                            .map(|before| format!("t{before}"))
                            .collect(),
                        group: None,
                    })
                    .collect();
                Roadmap {
                    title: "A map".into(),
                    description: String::new(),
                    topics,
                }
            })
    }

    proptest! {
        #[test]
        fn every_layer_is_above_its_prerequisites(map in acyclic()) {
            prop_assert!(map.graph_errors().is_empty());
            let layers = map.layers().unwrap();
            let layer_of = |name: &str| {
                layers[map.topics.iter().position(|t| t.name == name).unwrap()]
            };
            for (topic, &layer) in map.topics.iter().zip(&layers) {
                for before in &topic.after {
                    prop_assert!(layer > layer_of(before), "{before} → {}", topic.name);
                }
                // No higher than it has to be: one above its highest prerequisite.
                let highest = topic.after.iter().map(|b| layer_of(b) + 1).max();
                prop_assert_eq!(layer, highest.unwrap_or(0));
            }
        }

        /// Every topic once, after those it names, and the file's order where that allows it.
        #[test]
        fn the_reading_order_follows_the_prerequisites_then_the_file(map in acyclic()) {
            let order = map.reading_order();
            prop_assert_eq!(order.len(), map.topics.len());
            for (at, name) in order.iter().enumerate() {
                let ready = map.topics.iter().find(|topic| {
                    !order[..at].contains(&topic.name.as_str())
                        && topic.after.iter().all(|before| order[..at].contains(&before.as_str()))
                });
                prop_assert_eq!(Some(*name), ready.map(|topic| topic.name.as_str()));
            }
        }

        /// The file's order is valid exactly when no topic is listed before one it comes after.
        #[test]
        fn the_file_is_in_order_when_no_topic_comes_before_a_prerequisite(map in acyclic()) {
            let in_order = map.topics.iter().enumerate().all(|(at, topic)| {
                topic.after.iter().all(|before| {
                    map.topics[..at].iter().any(|t| &t.name == before)
                })
            });
            prop_assert_eq!(map.errors().is_empty(), in_order, "{:?}", map.errors());
            if !in_order {
                // Reading them in the order of the graph is then what the path would be.
                let mut ordered = map.clone();
                let names: Vec<String> =
                    map.reading_order().iter().map(|n| (*n).to_owned()).collect();
                ordered.topics.sort_by_key(|t| names.iter().position(|n| n == &t.name));
                prop_assert!(ordered.errors().is_empty());
            }
        }

        #[test]
        fn an_edge_back_to_the_start_of_a_path_is_a_cycle(map in acyclic()) {
            let mut map = map;
            let layers = map.layers().unwrap();
            let top = (0..layers.len()).max_by_key(|&i| layers[i]).unwrap();
            // Walk down from the highest topic to a root, then make the root come after it.
            let mut at = top;
            while let Some(before) = map.topics[at].after.first() {
                at = map.topics.iter().position(|t| &t.name == before).unwrap();
            }
            let top = map.topics[top].name.clone();
            map.topics[at].after.push(top);
            let cycle = map.layers().unwrap_err();
            prop_assert_eq!(cycle.first(), cycle.last());
            for pair in cycle.windows(2) {
                let to = map.topics.iter().find(|t| t.name == pair[1]).unwrap();
                prop_assert!(to.after.contains(&pair[0]), "{:?}", cycle);
            }
        }
    }
}
