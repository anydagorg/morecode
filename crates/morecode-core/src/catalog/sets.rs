//! The packs' sets, resolved once every pack has loaded: a set may name problems of any pack.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, ProblemSet, SetSection};

use super::Diagnostic;

/// A set a pack ships, naming only problems the catalog has. Read-only.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackSet {
    pub id: String,
    /// The pack it comes from.
    pub pack: String,
    pub title: String,
    pub description: String,
    /// The problems in order. A set without sections has one with no title.
    pub sections: Vec<SetSection>,
}

impl PackSet {
    /// Every slug, in the set's order.
    pub fn slugs(&self) -> impl Iterator<Item = &str> {
        self.sections
            .iter()
            .flat_map(|section| section.problems.iter().map(String::as_str))
    }
}

/// What a pack brings: its directory, its name and its valid sets.
pub(super) struct Source<'a> {
    pub dir: &'a Path,
    pub pack: &'a str,
    pub sets: &'a [ProblemSet],
}

/// The sets of `packs`, in their load order, without the problems `known` says no pack has. An id
/// belongs to the first pack to use it. What is left out is added to `diagnostics`.
pub(super) fn resolve<'a>(
    packs: impl IntoIterator<Item = Source<'a>>,
    known: impl Fn(&str) -> bool,
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<PackSet> {
    let mut taken_by: BTreeMap<&str, &str> = BTreeMap::new();
    let mut found = Vec::new();
    for source in packs {
        for set in source.sets {
            let path: PathBuf = Path::new(pack::SETS_DIR).join(format!("{}.toml", set.id));
            let mut report = |reason: String| {
                diagnostics.push(Diagnostic {
                    pack_dir: source.dir.to_owned(),
                    path: path.clone(),
                    reason,
                });
            };
            if let Some(owner) = taken_by.get(set.id.as_str()) {
                report(format!(
                    "skipped: the pack `{owner}` already has a set `{}`",
                    set.id
                ));
                continue;
            }
            taken_by.insert(&set.id, source.pack);
            // A slug is in a set once, so each unknown one is listed once.
            let mut unknown = Vec::new();
            let sections = set
                .sections
                .iter()
                .map(|section| SetSection {
                    title: section.title.clone(),
                    problems: section
                        .problems
                        .iter()
                        .filter(|slug| {
                            let found = known(slug);
                            if !found {
                                unknown.push(slug.as_str());
                            }
                            found
                        })
                        .cloned()
                        .collect(),
                })
                .collect();
            for slug in unknown {
                report(format!("left out `{slug}`: no pack has that problem"));
            }
            found.push(PackSet {
                id: set.id.clone(),
                pack: source.pack.to_owned(),
                title: set.title.clone(),
                description: set.description.clone(),
                sections,
            });
        }
    }
    found
}
