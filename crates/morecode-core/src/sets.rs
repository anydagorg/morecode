//! Problem sets: the packs' own, which are read-only.
//!
//! A pack's set is named by its file (`blind-75`) and its problems are resolved once every pack has
//! loaded, so one may span several packs.

use std::collections::HashMap;

use morecode_judge::pack::SetSection;

use crate::catalog::{Catalog, CatalogError, PackSet, SearchQuery};
use crate::store::{Difficulty, ProblemSummary, Status, Store, StoreError};

/// How many of a set's problems of one difficulty there are, and how many are solved.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Tally {
    pub total: usize,
    pub solved: usize,
}

/// A set's progress.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Counts {
    pub total: usize,
    pub solved: usize,
    /// Tried and not solved.
    pub attempted: usize,
    pub easy: Tally,
    pub medium: Tally,
    pub hard: Tally,
}

impl Counts {
    fn add(&mut self, problem: &ProblemSummary) {
        let solved = usize::from(problem.status == Status::Solved);
        self.total += 1;
        self.solved += solved;
        self.attempted += usize::from(problem.status == Status::Attempted);
        let tally = match problem.difficulty {
            Difficulty::Easy => &mut self.easy,
            Difficulty::Medium => &mut self.medium,
            Difficulty::Hard => &mut self.hard,
        };
        tally.total += 1;
        tally.solved += solved;
    }
}

/// A set as a list of sets shows it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Summary {
    pub id: String,
    /// The pack it comes from.
    pub pack: String,
    pub title: String,
    pub description: String,
    pub counts: Counts,
}

/// One problem of a set.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    /// Its number in the set, from 0, across the sections.
    pub position: usize,
    pub problem: ProblemSummary,
}

/// One part of a set. A set without sections has one with no title.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Section {
    pub title: Option<String>,
    pub problems: Vec<Entry>,
}

/// A set with its problems.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct View {
    pub summary: Summary,
    pub sections: Vec<Section>,
}

/// Why a set could not be read.
#[derive(Debug, thiserror::Error)]
pub enum SetError {
    #[error(transparent)]
    Store(#[from] StoreError),

    #[error("there is no set `{0}`")]
    Unknown(String),
}

/// Every problem with the user's progress, by slug.
fn problems(catalog: &Catalog, store: &Store) -> Result<HashMap<String, ProblemSummary>, SetError> {
    let listed = catalog
        .search(store, &SearchQuery::default())
        .map_err(|error| match error {
            CatalogError::Store(error) => SetError::Store(error),
            other => unreachable!("listing every problem names no set and reads no file: {other}"),
        })?;
    Ok(listed.into_iter().map(|p| (p.slug.clone(), p)).collect())
}

/// What a set is before its problems are looked up.
struct Outline {
    id: String,
    pack: String,
    title: String,
    description: String,
    sections: Vec<SetSection>,
}

impl From<&PackSet> for Outline {
    fn from(set: &PackSet) -> Self {
        Self {
            id: set.id.clone(),
            pack: set.pack.clone(),
            title: set.title.clone(),
            description: set.description.clone(),
            sections: set.sections.clone(),
        }
    }
}

fn fill(outline: Outline, known: &HashMap<String, ProblemSummary>) -> View {
    let mut counts = Counts::default();
    let mut position = 0;
    let sections = outline
        .sections
        .into_iter()
        .map(|section| {
            let mut problems = Vec::new();
            for slug in section.problems {
                if let Some(problem) = known.get(&slug) {
                    counts.add(problem);
                    problems.push(Entry {
                        position,
                        problem: problem.clone(),
                    });
                }
                position += 1;
            }
            Section {
                title: section.title,
                problems,
            }
        })
        .collect();
    View {
        summary: Summary {
            id: outline.id,
            pack: outline.pack,
            title: outline.title,
            description: outline.description,
            counts,
        },
        sections,
    }
}

/// Every set with its progress, in the packs' load order.
pub fn list(catalog: &Catalog, store: &Store) -> Result<Vec<Summary>, SetError> {
    let known = problems(catalog, store)?;
    Ok(catalog
        .pack_sets()
        .iter()
        .map(Outline::from)
        .map(|outline| fill(outline, &known).summary)
        .collect())
}

/// The set `id` with its problems in order and the user's progress on each.
pub fn view(catalog: &Catalog, store: &Store, id: &str) -> Result<View, SetError> {
    let outline = Outline::from(
        catalog
            .pack_set(id)
            .ok_or_else(|| SetError::Unknown(id.to_owned()))?,
    );
    Ok(fill(outline, &problems(catalog, store)?))
}
