//! Roadmaps: the packs' topic graphs, laid out in layers, with the user's progress per topic.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{ROADMAPS_DIR, Roadmap, RoadmapFile};

use super::{Catalog, Difficulty, ProblemSummary, SearchQuery, Status};
use crate::store::{Store, StoreError};

/// A roadmap the catalog lists.
#[derive(Debug)]
pub(super) struct Listed {
    pub(super) id: String,
    pack: String,
    pub(super) roadmap: Roadmap,
}

impl Listed {
    /// Its topics, in the order to read them.
    pub(super) fn topics(&self) -> Vec<&str> {
        self.roadmap.reading_order()
    }
}

/// Adds the roadmaps of the pack `pack` to `listed`. An id is unique across packs: one an earlier
/// pack took is reported and left out.
pub(super) fn list(
    listed: &mut Vec<Listed>,
    pack: &str,
    files: &[RoadmapFile],
    report: &mut impl FnMut(PathBuf, String),
) {
    for file in files {
        match listed.iter().find(|l| l.id == file.id) {
            Some(owner) => report(
                Path::new(ROADMAPS_DIR).join(format!("{}.toml", file.id)),
                format!(
                    "skipped: the pack `{}` already has a roadmap `{}`",
                    owner.pack, file.id
                ),
            ),
            None => listed.push(Listed {
                id: file.id.clone(),
                pack: pack.to_owned(),
                roadmap: file.roadmap.clone(),
            }),
        }
    }
}

/// A roadmap as a list shows it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RoadmapSummary {
    pub id: String,
    pub pack: String,
    pub title: String,
    pub description: String,
    /// How many topics it has.
    pub topics: usize,
}

/// A roadmap laid out, with the user's progress.
#[derive(Debug, Clone, PartialEq)]
pub struct RoadmapView {
    pub id: String,
    pub pack: String,
    pub title: String,
    pub description: String,
    /// By layer, then position.
    pub topics: Vec<TopicView>,
    /// Each prerequisite with the topic that comes after it, as the file lists them.
    pub edges: Vec<(String, String)>,
    /// The set the counts are within; `None` when they are of every problem.
    pub set: Option<SetView>,
}

/// The problems a roadmap is counted within: a set's, by slug.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Within {
    pub id: String,
    pub title: String,
    pub slugs: HashSet<String>,
}

/// The set a [`RoadmapView`] is counted within.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SetView {
    pub id: String,
    pub title: String,
    /// How many of the set's problems have a main topic that this roadmap has no topic for. They
    /// are on no topic, so on no count.
    pub unplaced: usize,
}

/// How many problems there are of something, and how many of them are solved.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Tally {
    pub total: usize,
    pub solved: usize,
}

/// A topic's [`Tally`] for each difficulty.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ByDifficulty {
    pub easy: Tally,
    pub medium: Tally,
    pub hard: Tally,
}

/// A topic of a [`RoadmapView`].
#[derive(Debug, Clone, PartialEq)]
pub struct TopicView {
    pub name: String,
    /// The length of the longest path to it from a topic with no prerequisites.
    pub layer: u32,
    /// Its place in the layer, from 0, in the file's order.
    pub position: u32,
    pub total: usize,
    pub solved: usize,
    /// Submitted and not solved yet.
    pub attempted: usize,
    pub by_difficulty: ByDifficulty,
    /// Every problem is solved, and there is at least one.
    pub done: bool,
    /// Every loaded problem whose main topic this is, in pack order. Each is under one topic at
    /// most, so that solving it moves one count.
    pub problems: Vec<ProblemSummary>,
}

impl TopicView {
    fn new(name: &str, layer: u32, position: u32, problems: Vec<ProblemSummary>) -> Self {
        let mut by_difficulty = ByDifficulty::default();
        for problem in &problems {
            let tally = match problem.difficulty {
                Difficulty::Easy => &mut by_difficulty.easy,
                Difficulty::Medium => &mut by_difficulty.medium,
                Difficulty::Hard => &mut by_difficulty.hard,
            };
            tally.total += 1;
            tally.solved += usize::from(problem.status == Status::Solved);
        }
        let count = |status| problems.iter().filter(|p| p.status == status).count();
        let total = problems.len();
        let solved = count(Status::Solved);
        Self {
            name: name.to_owned(),
            layer,
            position,
            total,
            solved,
            attempted: count(Status::Attempted),
            by_difficulty,
            done: total > 0 && solved == total,
            problems,
        }
    }
}

impl Catalog {
    /// The roadmaps of the loaded packs, in the order the packs were loaded.
    pub fn roadmaps(&self) -> Vec<RoadmapSummary> {
        self.roadmaps
            .iter()
            .map(|listed| RoadmapSummary {
                id: listed.id.clone(),
                pack: listed.pack.clone(),
                title: listed.roadmap.title.clone(),
                description: listed.roadmap.description.clone(),
                topics: listed.roadmap.topics.len(),
            })
            .collect()
    }

    /// The topics of the roadmap `id` in the order to read them one after the other: the file's,
    /// but with a topic waiting until every one it comes after has been read. `None` when no pack
    /// has it.
    pub fn reading_order(&self, id: &str) -> Option<Vec<String>> {
        let listed = self.roadmaps.iter().find(|l| l.id == id)?;
        Some(listed.topics().into_iter().map(str::to_owned).collect())
    }

    /// The roadmap `id` with the user's progress on each of its topics; `None` when no pack has
    /// it.
    pub fn roadmap(&self, store: &Store, id: &str) -> Result<Option<RoadmapView>, StoreError> {
        self.roadmap_within(store, id, None)
    }

    /// The same, counting only the problems of `within` when it is given: each topic keeps its
    /// problems of the set, in its own order, and a topic the set has none of stays with none.
    pub fn roadmap_within(
        &self,
        store: &Store,
        id: &str,
        within: Option<&Within>,
    ) -> Result<Option<RoadmapView>, StoreError> {
        let Some(listed) = self.roadmaps.iter().find(|l| l.id == id) else {
            return Ok(None);
        };
        let mut problems = store.search_problems(&SearchQuery::default(), None)?;
        if let Some(within) = within {
            problems.retain(|p| within.slugs.contains(&p.slug));
        }
        let roadmap = &listed.roadmap;
        let set = within.map(|within| SetView {
            id: within.id.clone(),
            title: within.title.clone(),
            unplaced: problems
                .iter()
                .filter(|p| {
                    !p.topics
                        .first()
                        .is_some_and(|main| roadmap.topics.iter().any(|t| &t.name == main))
                })
                .count(),
        });
        let layers = roadmap
            .layers()
            .expect("the loader leaves out a roadmap with a cycle");
        let mut topics: Vec<TopicView> = roadmap
            .topics
            .iter()
            .zip(&layers)
            .enumerate()
            .map(|(at, (topic, &layer))| {
                let position = layers[..at].iter().filter(|&&l| l == layer).count();
                let of_topic = problems
                    .iter()
                    .filter(|p| p.topics.first() == Some(&topic.name))
                    .cloned()
                    .collect();
                TopicView::new(&topic.name, layer, position as u32, of_topic)
            })
            .collect();
        topics.sort_by_key(|t| (t.layer, t.position));
        let edges = roadmap
            .topics
            .iter()
            .flat_map(|topic| {
                topic
                    .after
                    .iter()
                    .map(|before| (before.clone(), topic.name.clone()))
            })
            .collect();
        Ok(Some(RoadmapView {
            id: listed.id.clone(),
            pack: listed.pack.clone(),
            title: listed.roadmap.title.clone(),
            description: listed.roadmap.description.clone(),
            topics,
            edges,
            set,
        }))
    }
}
