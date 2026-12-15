//! Subjects: what the packs teach (`pack.toml`'s `subject`), each with its packs, problems, wiki
//! pages and roadmaps.

use std::collections::BTreeSet;

use super::{Catalog, SearchQuery, Status};
use crate::store::{Store, StoreError};

/// A subject as Learn shows it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubjectSummary {
    /// The slug the packs write, such as `algorithms`.
    pub id: String,
    /// Its name, made from the slug: `system-design` is "System design".
    pub title: String,
    /// The packs that teach it, in the order they loaded.
    pub packs: Vec<String>,
    /// The ids of its packs' roadmaps, in the order they loaded.
    pub roadmaps: Vec<String>,
    /// How many different topics its roadmaps have.
    pub topics: usize,
    /// How many wiki pages its packs have.
    pub pages: usize,
    /// How many problems its packs have, and how many of them are solved.
    pub problems: usize,
    pub solved: usize,
}

/// A subject's name, from its slug: the words of the slug, the first with a capital.
pub fn subject_title(id: &str) -> String {
    let words = id.replace('-', " ");
    let mut letters = words.chars();
    match letters.next() {
        Some(first) => first.to_uppercase().chain(letters).collect(),
        None => String::new(),
    }
}

impl Catalog {
    /// The subjects of the loaded packs, in the order their first pack loaded: `algorithms`, the
    /// starter pack's, first.
    pub fn subjects(&self, store: &Store) -> Result<Vec<SubjectSummary>, StoreError> {
        let problems = store.search_problems(&SearchQuery::default(), None)?;
        let pages = self.wiki.summaries();
        Ok(self
            .subjects
            .iter()
            .map(|(id, packs)| {
                let of_subject: Vec<_> = problems
                    .iter()
                    .filter(|problem| packs.contains(&problem.pack))
                    .collect();
                let roadmaps: Vec<_> = self
                    .roadmaps
                    .iter()
                    .filter(|listed| listed.subject() == id)
                    .collect();
                let topics: BTreeSet<&str> =
                    roadmaps.iter().flat_map(|listed| listed.topics()).collect();
                SubjectSummary {
                    id: id.clone(),
                    title: subject_title(id),
                    packs: packs.clone(),
                    roadmaps: roadmaps
                        .iter()
                        .map(|listed| listed.id().to_owned())
                        .collect(),
                    topics: topics.len(),
                    pages: pages.iter().filter(|page| page.subject == *id).count(),
                    problems: of_subject.len(),
                    solved: of_subject
                        .iter()
                        .filter(|problem| problem.status == Status::Solved)
                        .count(),
                }
            })
            .collect())
    }

    /// Whether a loaded pack teaches `subject`.
    pub fn has_subject(&self, subject: &str) -> bool {
        self.subjects.iter().any(|(id, _)| id == subject)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_title_is_the_slug_in_words() {
        assert_eq!(subject_title("algorithms"), "Algorithms");
        assert_eq!(subject_title("system-design"), "System design");
        assert_eq!(subject_title("3d-graphics"), "3d graphics");
    }
}
