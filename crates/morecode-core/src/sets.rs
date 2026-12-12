//! Problem sets: the packs' own, which are read-only, and the user's, kept in the store.
//!
//! A pack's set is named by its file (`blind-75`); one of the user's by `my-<number>`, a form no
//! pack may use, so the two can never collide. A user's set keeps a problem that has left its
//! pack, as progress is kept: its view lists it under `missing`.

use std::collections::HashMap;

use morecode_judge::pack::{OWN_SET_PREFIX, SetSection};

use crate::catalog::{Catalog, CatalogError, PackSet, SearchQuery};
use crate::store::{Difficulty, ProblemSummary, SetChange, Status, Store, StoreError, StoredSet};

/// How many of a set's problems of one difficulty there are, and how many are solved.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Tally {
    pub total: usize,
    pub solved: usize,
}

/// A set's progress. Problems no pack has now are not counted.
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
    /// The pack it comes from, so it is read-only; `None` for one of the user's.
    pub pack: Option<String>,
    pub title: String,
    pub description: String,
    pub counts: Counts,
}

/// One problem of a set.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    /// Its number in the set, from 0, across the sections: what [`move_to`] takes.
    pub position: usize,
    pub problem: ProblemSummary,
}

/// One part of a set. A set without sections has one with no title.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Section {
    pub title: Option<String>,
    pub problems: Vec<Entry>,
}

/// A problem of one of the user's sets that no pack has now.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Missing {
    pub position: usize,
    pub slug: String,
}

/// A set with its problems.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct View {
    pub summary: Summary,
    pub sections: Vec<Section>,
    /// Always empty for a pack's set, which leaves unknown problems out when it loads.
    pub missing: Vec<Missing>,
}

/// Why a set could not be read or changed.
#[derive(Debug, thiserror::Error)]
pub enum SetError {
    #[error(transparent)]
    Store(#[from] StoreError),

    #[error("there is no set `{0}`")]
    Unknown(String),

    #[error(
        "`{id}` is a set of the pack `{pack}` and is read-only; create a set of your own to \
         change one"
    )]
    ReadOnly { id: String, pack: String },

    #[error("there is no problem `{0}`")]
    UnknownProblem(String),

    #[error("the set `{id}` does not hold `{slug}`")]
    NotInSet { id: String, slug: String },

    #[error("{0}")]
    Invalid(&'static str),
}

/// The number in `my-<number>`; `None` for any other id.
fn own_number(id: &str) -> Option<i64> {
    let number: i64 = id.strip_prefix(OWN_SET_PREFIX)?.parse().ok()?;
    // Only the one way of writing it: `my-07` and `my-+7` name nothing.
    (own_id(number) == id).then_some(number)
}

fn own_id(number: i64) -> String {
    format!("{OWN_SET_PREFIX}{number}")
}

/// The user's set that `id` names, to change: refused for a pack's set.
fn own(catalog: &Catalog, id: &str) -> Result<i64, SetError> {
    if let Some(number) = own_number(id) {
        return Ok(number);
    }
    Err(match catalog.pack_set(id) {
        Some(set) => SetError::ReadOnly {
            id: id.to_owned(),
            pack: set.pack.clone(),
        },
        None => SetError::Unknown(id.to_owned()),
    })
}

/// The slugs of the set `id` in its order, whether a pack has them or not; `None` when there is no
/// such set.
pub(crate) fn slugs(
    catalog: &Catalog,
    store: &Store,
    id: &str,
) -> Result<Option<Vec<String>>, StoreError> {
    if let Some(number) = own_number(id) {
        return Ok(match store.user_set(number)? {
            Some(_) => Some(store.set_items(number)?),
            None => None,
        });
    }
    Ok(catalog
        .pack_set(id)
        .map(|set| set.slugs().map(str::to_owned).collect()))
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
    pack: Option<String>,
    title: String,
    description: String,
    sections: Vec<SetSection>,
}

impl From<&PackSet> for Outline {
    fn from(set: &PackSet) -> Self {
        Self {
            id: set.id.clone(),
            pack: Some(set.pack.clone()),
            title: set.title.clone(),
            description: set.description.clone(),
            sections: set.sections.clone(),
        }
    }
}

fn own_outline(store: &Store, set: StoredSet) -> Result<Outline, StoreError> {
    Ok(Outline {
        id: own_id(set.id),
        pack: None,
        sections: vec![SetSection {
            title: None,
            problems: store.set_items(set.id)?,
        }],
        title: set.title,
        description: set.description,
    })
}

fn fill(outline: Outline, known: &HashMap<String, ProblemSummary>) -> View {
    let mut counts = Counts::default();
    let mut missing = Vec::new();
    let mut position = 0;
    let sections = outline
        .sections
        .into_iter()
        .map(|section| {
            let mut problems = Vec::new();
            for slug in section.problems {
                match known.get(&slug) {
                    Some(problem) => {
                        counts.add(problem);
                        problems.push(Entry {
                            position,
                            problem: problem.clone(),
                        });
                    }
                    None => missing.push(Missing { position, slug }),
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
        missing,
    }
}

/// Every set with its progress: the packs' in their load order, then the user's, oldest first.
pub fn list(catalog: &Catalog, store: &Store) -> Result<Vec<Summary>, SetError> {
    let known = problems(catalog, store)?;
    let mut outlines: Vec<Outline> = catalog.pack_sets().iter().map(Outline::from).collect();
    for set in store.user_sets()? {
        outlines.push(own_outline(store, set)?);
    }
    Ok(outlines
        .into_iter()
        .map(|outline| fill(outline, &known).summary)
        .collect())
}

/// The set `id` with its problems in order and the user's progress on each.
pub fn view(catalog: &Catalog, store: &Store, id: &str) -> Result<View, SetError> {
    let unknown = || SetError::Unknown(id.to_owned());
    let outline = match own_number(id) {
        Some(number) => own_outline(store, store.user_set(number)?.ok_or_else(unknown)?)?,
        None => Outline::from(catalog.pack_set(id).ok_or_else(unknown)?),
    };
    Ok(fill(outline, &problems(catalog, store)?))
}

/// A title as it is stored: trimmed, on one line and not empty.
fn title(text: &str) -> Result<&str, SetError> {
    let text = text.trim();
    if text.is_empty() {
        Err(SetError::Invalid("a set needs a title"))
    } else if text.chars().any(char::is_control) {
        Err(SetError::Invalid("a set's title is one line of text"))
    } else {
        Ok(text)
    }
}

/// A new empty set of the user's.
pub fn create(
    catalog: &Catalog,
    store: &Store,
    new_title: &str,
    description: &str,
) -> Result<View, SetError> {
    let number = store.create_set(title(new_title)?, description.trim())?;
    view(catalog, store, &own_id(number))
}

/// Renames or describes one of the user's sets; what is left out stays.
pub fn update(
    catalog: &Catalog,
    store: &Store,
    id: &str,
    new_title: Option<&str>,
    description: Option<&str>,
) -> Result<View, SetError> {
    let number = own(catalog, id)?;
    let new_title = new_title.map(title).transpose()?;
    if !store.update_set(number, new_title, description.map(str::trim))? {
        return Err(SetError::Unknown(id.to_owned()));
    }
    view(catalog, store, id)
}

/// Deletes one of the user's sets. Its problems keep their progress.
pub fn delete(catalog: &Catalog, store: &Store, id: &str) -> Result<(), SetError> {
    if store.delete_set(own(catalog, id)?)? {
        Ok(())
    } else {
        Err(SetError::Unknown(id.to_owned()))
    }
}

fn changed(
    catalog: &Catalog,
    store: &Store,
    id: &str,
    slug: &str,
    change: SetChange,
) -> Result<View, SetError> {
    match change {
        SetChange::NoSet => Err(SetError::Unknown(id.to_owned())),
        SetChange::NotInSet => Err(SetError::NotInSet {
            id: id.to_owned(),
            slug: slug.to_owned(),
        }),
        SetChange::Done => view(catalog, store, id),
    }
}

/// Puts a problem at the end of one of the user's sets; one it already holds stays where it is.
pub fn add(catalog: &Catalog, store: &Store, id: &str, slug: &str) -> Result<View, SetError> {
    let number = own(catalog, id)?;
    if !catalog.contains(slug) {
        return Err(SetError::UnknownProblem(slug.to_owned()));
    }
    let change = store.add_set_item(number, slug)?;
    changed(catalog, store, id, slug, change)
}

/// Takes a problem out of one of the user's sets, whether or not a pack still has it.
pub fn remove(catalog: &Catalog, store: &Store, id: &str, slug: &str) -> Result<View, SetError> {
    let change = store.remove_set_item(own(catalog, id)?, slug)?;
    changed(catalog, store, id, slug, change)
}

/// Moves a problem of one of the user's sets to `position`, from 0; past the end is the end.
pub fn move_to(
    catalog: &Catalog,
    store: &Store,
    id: &str,
    slug: &str,
    position: usize,
) -> Result<View, SetError> {
    let change = store.move_set_item(own(catalog, id)?, slug, position)?;
    changed(catalog, store, id, slug, change)
}
