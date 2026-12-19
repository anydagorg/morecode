//! What to do today, for each area: the reviews that are due, the problem left unfinished, and the
//! next topic of the learning path with the lesson to read first. The steps come in this order, each left
//! out when there is none. See `docs/architecture/core.md`.
//!
//! There is an area per subject an installed pack teaches, Algorithms first and always there (S11).
//! The problems are all Algorithms': it is the section with Problems. Another subject's area has
//! its decks.

use std::collections::HashMap;

use crate::cards::{self, DeckSummary};
use crate::catalog::{Catalog, ProblemSummary, SearchQuery, Status, Subject, WikiSummary};
use crate::progress::{self, LANGUAGE};
use crate::reviews::{self, ProblemReview, ReviewError};
use crate::store::Store;

/// The id of the area of the problems, always the first.
pub const ALGORITHMS: &str = "algorithms";

/// Every area, with what to do in it today.
#[derive(Debug, Clone, PartialEq)]
pub struct Today {
    pub areas: Vec<Area>,
}

/// One area of study.
#[derive(Debug, Clone, PartialEq)]
pub struct Area {
    pub id: String,
    pub name: String,
    /// Its problems with an accepted Submit, out of `total`.
    pub solved: usize,
    pub total: usize,
    /// Problems solved for the first time since Monday, where the user is.
    pub solved_this_week: usize,
    /// How many flashcards its decks have, and how many of them are known ("32 of 160 cards
    /// known", S13).
    pub cards: usize,
    pub cards_known: usize,
    /// In this order, each left out when there is none: [`Step::Review`], [`Step::Continue`],
    /// [`Step::NextTopic`].
    pub steps: Vec<Step>,
}

/// One thing to do.
#[derive(Debug, Clone, PartialEq)]
pub enum Step {
    Review(ReviewStep),
    Continue(ContinueStep),
    NextTopic(NextTopicStep),
}

/// The problems due today, as `GET /api/reviews` lists them, and the area's decks with cards due.
#[derive(Debug, Clone, PartialEq)]
pub struct ReviewStep {
    /// In the review queue's order; only in Algorithms' area. With `decks`, never both empty.
    pub problems: Vec<ProblemReview>,
    /// The area's decks with a card due, in the review queue's order (S11).
    pub decks: Vec<DeckSummary>,
    /// How long they take, in seconds: for each, the usual time for its difficulty. Left out when
    /// there is no timed solve yet for one of the difficulties.
    pub estimate_seconds: Option<u64>,
}

/// The problem last worked on and not solved.
#[derive(Debug, Clone, PartialEq)]
pub struct ContinueStep {
    pub problem: ProblemSummary,
    /// When its draft was saved, in milliseconds since the Unix epoch; `None` when it has none and
    /// was only submitted.
    pub draft_saved_at: Option<i64>,
    /// When it was last worked on: the later of its draft and its last Run or Submit.
    pub last_worked_at: i64,
    /// The usual time of a solve at its difficulty, in seconds; left out until one is timed.
    pub usual_seconds: Option<u64>,
}

/// The first topic of the learning path that has problems left.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NextTopicStep {
    pub topic: String,
    pub solved: usize,
    pub total: usize,
    /// The first page of the topic in the wiki's order: its overview, then by `order`.
    pub lesson: Option<WikiSummary>,
}

/// What to do today in every area.
pub fn today(store: &Store, catalog: &Catalog) -> Result<Today, ReviewError> {
    let problems = catalog.search(store, &SearchQuery::default())?;
    let input = store.stats_input()?;
    let usual = progress::usual_times(&input.problems, &input.submissions);
    let solved_this_week = progress::count_stats(&input.problems, &input.submissions, input.today)
        .weeks
        .last()
        .map_or(0, |week| week.new);
    let solved = problems
        .iter()
        .filter(|problem| problem.status == Status::Solved)
        .count();

    let queue = reviews::queue(store, catalog)?;
    let every_deck = cards::listed(store, catalog, None, false)?;
    let mut areas = Vec::new();
    for subject in Subject::ALL {
        let algorithms = subject == Subject::Algorithms;
        if !algorithms && !catalog.has_subject(subject) {
            continue;
        }
        let of_subject = |deck: &&DeckSummary| deck.subject == subject;
        let decks: Vec<DeckSummary> = queue.decks.iter().filter(of_subject).cloned().collect();
        let due = if algorithms {
            queue.today.clone()
        } else {
            Vec::new()
        };
        let mut steps = Vec::new();
        if !due.is_empty() || !decks.is_empty() {
            let estimate_seconds = due
                .iter()
                .map(|one| usual.of(one.problem.difficulty))
                .sum::<Option<u64>>();
            steps.push(Step::Review(ReviewStep {
                problems: due,
                decks,
                estimate_seconds,
            }));
        }
        if algorithms {
            if let Some(step) =
                to_continue(store, &problems, |problem| usual.of(problem.difficulty))?
            {
                steps.push(Step::Continue(step));
            }
            if let Some(step) = next_topic(store, catalog)? {
                steps.push(Step::NextTopic(step));
            }
        }
        let own: Vec<&DeckSummary> = every_deck.iter().filter(of_subject).collect();
        areas.push(Area {
            id: subject.as_str().to_owned(),
            name: subject.name().to_owned(),
            solved: if algorithms { solved } else { 0 },
            total: if algorithms { problems.len() } else { 0 },
            solved_this_week: if algorithms { solved_this_week } else { 0 },
            cards: own.iter().map(|deck| deck.cards).sum(),
            cards_known: own.iter().map(|deck| deck.known).sum(),
            steps,
        });
    }
    Ok(Today { areas })
}

/// The unsolved problem of `problems` that was worked on last: by its draft or by a Run or Submit.
fn to_continue(
    store: &Store,
    problems: &[ProblemSummary],
    usual: impl Fn(&ProblemSummary) -> Option<u64>,
) -> Result<Option<ContinueStep>, ReviewError> {
    let by_slug: HashMap<&str, &ProblemSummary> = problems
        .iter()
        .filter(|problem| problem.status != Status::Solved)
        .map(|problem| (problem.slug.as_str(), problem))
        .collect();
    let last = store
        .worked_on(LANGUAGE)?
        .into_iter()
        .filter(|worked| by_slug.contains_key(worked.slug.as_str()))
        // The latest, and the first slug when two were touched at the same moment.
        .max_by(|a, b| {
            a.last_at()
                .cmp(&b.last_at())
                .then_with(|| b.slug.cmp(&a.slug))
        });
    Ok(last.map(|worked| {
        let problem = by_slug[worked.slug.as_str()];
        ContinueStep {
            problem: problem.clone(),
            draft_saved_at: worked.draft_saved_at,
            last_worked_at: worked.last_at(),
            usual_seconds: usual(problem),
        }
    }))
}

/// The first topic of the Algorithms learning path, in its order, whose problems are not all
/// solved, with its first lesson. A topic with no problem is skipped.
fn next_topic(store: &Store, catalog: &Catalog) -> Result<Option<NextTopicStep>, ReviewError> {
    let path = catalog.path(store, Subject::Algorithms)?;
    let Some(topic) = path
        .topics
        .into_iter()
        .find(|topic| topic.solved < topic.problems.len())
    else {
        return Ok(None);
    };
    let lesson = catalog
        .wiki(store, None, Some(Subject::Algorithms))?
        .into_iter()
        .find(|page| page.topic() == Some(topic.name.as_str()));
    Ok(Some(NextTopicStep {
        total: topic.problems.len(),
        solved: topic.solved,
        topic: topic.name,
        lesson,
    }))
}
