//! Subjects: what the packs teach (`pack.toml`'s `subject`), each with its packs and how much of it
//! there is and is done.

use super::{Catalog, SearchQuery, Status, Subject, TopicState};
use crate::store::{Store, StoreError};

/// A subject some loaded pack teaches, with its counts.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SubjectSummary {
    pub subject: Subject,
    /// The packs that teach it, in the order they loaded.
    pub packs: Vec<String>,
    /// How many topics its learning path has, and how many of them are done.
    pub topics: usize,
    pub topics_done: usize,
    /// How many wiki pages (lesson parts and other pages) its packs have, and how many of them
    /// are marked read.
    pub pages: usize,
    pub pages_read: usize,
    /// How many problems its packs have, and how many of them are solved.
    pub problems: usize,
    pub solved: usize,
}

impl Catalog {
    /// The subjects of the loaded packs, in [`Subject::ALL`]'s order: Algorithms first. A subject
    /// no loaded pack teaches is not there.
    pub fn subjects(&self, store: &Store) -> Result<Vec<SubjectSummary>, StoreError> {
        let problems = store.search_problems(&SearchQuery::default(), None)?;
        let reads = store.lesson_reads()?;
        let pages = self.wiki.summaries();
        let mut subjects = Vec::with_capacity(self.subjects.len());
        for (&subject, packs) in &self.subjects {
            let path = self.path(store, subject)?;
            let of_subject: Vec<_> = problems
                .iter()
                .filter(|problem| packs.contains(&problem.pack))
                .collect();
            let pages: Vec<_> = pages
                .iter()
                .filter(|page| page.subject == subject)
                .collect();
            subjects.push(SubjectSummary {
                subject,
                packs: packs.clone(),
                topics: path.topics.len(),
                topics_done: path
                    .topics
                    .iter()
                    .filter(|topic| topic.state == TopicState::Done)
                    .count(),
                pages: pages.len(),
                pages_read: pages
                    .iter()
                    .filter(|page| reads.contains_key(&page.slug))
                    .count(),
                problems: of_subject.len(),
                solved: of_subject
                    .iter()
                    .filter(|problem| problem.status == Status::Solved)
                    .count(),
            });
        }
        Ok(subjects)
    }

    /// Whether a loaded pack teaches `subject`.
    pub fn has_subject(&self, subject: Subject) -> bool {
        self.subjects.contains_key(&subject)
    }

    /// What the loaded pack `pack` teaches; [`Subject::Algorithms`] for a pack that is not loaded.
    pub(super) fn subject_of(&self, pack: &str) -> Subject {
        self.subjects
            .iter()
            .find(|(_, packs)| packs.iter().any(|name| name == pack))
            .map(|(&subject, _)| subject)
            .unwrap_or_default()
    }
}
