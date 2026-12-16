//! What to do today, for each area: the reviews that are due, the problem left unfinished, and the
//! next topic of the roadmap with the lesson to read first. The steps come in this order, each left
//! out when there is none. See `docs/architecture/core.md`.
//!
//! Until subjects ship there is one area, Algorithms, made of every installed problem; the answer
//! is a list of areas all the same.

use std::collections::HashMap;

use crate::catalog::{Catalog, ProblemSummary, SearchQuery, Status, WikiSummary};
use crate::progress::{self, LANGUAGE};
use crate::reviews::{self, ProblemReview, ReviewError};
use crate::store::Store;

/// The id of the one area there is.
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

/// The problems due today, as `GET /api/reviews` lists them.
#[derive(Debug, Clone, PartialEq)]
pub struct ReviewStep {
    /// In the review queue's order; never empty.
    pub problems: Vec<ProblemReview>,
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

/// The first topic of the first roadmap that has problems left.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NextTopicStep {
    pub roadmap: String,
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

    let mut steps = Vec::new();

    let due = reviews::queue(store, catalog)?.today;
    if !due.is_empty() {
        let estimate_seconds = due
            .iter()
            .map(|one| usual.of(one.problem.difficulty))
            .sum::<Option<u64>>();
        steps.push(Step::Review(ReviewStep {
            problems: due,
            estimate_seconds,
        }));
    }

    if let Some(step) = to_continue(store, &problems, |problem| usual.of(problem.difficulty))? {
        steps.push(Step::Continue(step));
    }

    if let Some(step) = next_topic(store, catalog)? {
        steps.push(Step::NextTopic(step));
    }

    Ok(Today {
        areas: vec![Area {
            id: ALGORITHMS.to_owned(),
            name: "Algorithms".to_owned(),
            solved,
            total: problems.len(),
            solved_this_week,
            steps,
        }],
    })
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

/// The first topic, in the order to read the first roadmap's, whose problems are not all solved,
/// with its first lesson. A topic with no problem is skipped.
fn next_topic(store: &Store, catalog: &Catalog) -> Result<Option<NextTopicStep>, ReviewError> {
    let Some(first) = catalog.roadmaps().into_iter().next() else {
        return Ok(None);
    };
    let (Some(order), Some(view)) = (
        catalog.reading_order(&first.id),
        catalog.roadmap(store, &first.id)?,
    ) else {
        return Ok(None);
    };
    let Some(topic) = order
        .iter()
        .filter_map(|name| view.topics.iter().find(|topic| &topic.name == name))
        .find(|topic| topic.solved < topic.total)
    else {
        return Ok(None);
    };
    let lesson = catalog
        .wiki(store, None)?
        .into_iter()
        .find(|page| page.topic() == Some(topic.name.as_str()));
    Ok(Some(NextTopicStep {
        roadmap: first.id,
        topic: topic.name.clone(),
        solved: topic.solved,
        total: topic.total,
        lesson,
    }))
}
