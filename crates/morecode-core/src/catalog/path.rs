//! The learning path of a subject: the topics of the first path a pack of that subject has (a file
//! of its `roadmaps/`), in the file's order, each with its lesson (the topic's wiki pages of the
//! subject), its problems (those of the subject's packs) and where the user is on both.

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

pub use morecode_judge::pack::topic_slug;
use morecode_judge::pack::{ROADMAPS_DIR, Roadmap, RoadmapFile, Subject};

use super::{Catalog, ProblemSummary, SearchQuery, Status};
use crate::cards::{self, rule::CardReview};
use crate::progress::LANGUAGE;
use crate::store::{Date, Store, StoreError};

/// A pack's path the catalog lists.
#[derive(Debug)]
pub(super) struct Listed {
    id: String,
    pack: String,
    /// What its pack teaches.
    subject: Subject,
    path: Roadmap,
}

impl Listed {
    /// Its topics, in the order to read them.
    pub(super) fn topics(&self) -> Vec<&str> {
        self.path.reading_order()
    }

    pub(super) fn subject(&self) -> Subject {
        self.subject
    }

    pub(super) fn path(&self) -> &Roadmap {
        &self.path
    }
}

/// Adds the paths of the pack `pack`, which teaches `subject`, to `listed`. An id is unique across
/// packs: one an earlier pack took is reported and left out.
pub(super) fn list(
    listed: &mut Vec<Listed>,
    pack: &str,
    subject: Subject,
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
                subject,
                path: file.roadmap.clone(),
            }),
        }
    }
}

/// Words read in a minute: a lesson's read time is its word count over this.
pub const WORDS_PER_MINUTE: usize = 200;

/// How far the user is on a topic: its lesson, its problems (M10) and its cards (S6).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TopicState {
    /// Nothing has been started: no page read, no problem started, no card answered.
    NotStarted,
    /// Something is started and the topic is not done.
    InProgress,
    /// The lesson is read, every problem is solved and every card is known.
    Done,
}

/// What a topic has, and how much of it the user has done.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct TopicCounts {
    /// Its lesson's pages, and how many of them are marked read.
    pub parts: usize,
    pub read: usize,
    /// Its problems, how many are solved, and how many are not untouched (attempted or solved).
    pub problems: usize,
    pub solved: usize,
    pub started: usize,
    /// Its deck's cards, how many are known (their last answer was right), and how many were ever
    /// answered.
    pub cards: usize,
    pub known: usize,
    pub answered: usize,
}

impl TopicState {
    /// The state of a topic with these counts.
    ///
    /// - It is **done** when it has a lesson, a problem or a card, every page is read, every
    ///   problem is solved and every card is known. A topic with no lesson has nothing to read,
    ///   one with no problem nothing to solve and one with no deck no card to know; one with none
    ///   of them is never done. So an Algorithms topic is done when its lesson is read and its
    ///   problems are solved (M10), and a System design topic when its lesson is read and its
    ///   cards are known (S6).
    /// - It is **in progress** when it is not done and a page is read, a problem is started or a
    ///   card was answered.
    /// - Otherwise it is **not started**.
    pub fn of(counts: TopicCounts) -> Self {
        let TopicCounts {
            parts,
            read,
            problems,
            solved,
            started,
            cards,
            known,
            answered,
        } = counts;
        let has_something = parts + problems + cards > 0;
        if has_something && read == parts && solved == problems && known == cards {
            Self::Done
        } else if read > 0 || started > 0 || answered > 0 {
            Self::InProgress
        } else {
            Self::NotStarted
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::NotStarted => "not_started",
            Self::InProgress => "in_progress",
            Self::Done => "done",
        }
    }
}

/// The index of the current topic, from each topic's state and when it was last worked on
/// ([`PathTopic::worked_at`]), in the path's order: the topic in progress worked on last, else the
/// first not started; `None` when every topic is done (or there is none) (B14).
///
/// Of topics in progress worked on at the same moment, the first on the path is current; one in
/// progress that was never worked on (its work since deleted) comes after every one that was.
pub fn current_topic(topics: &[(TopicState, Option<i64>)]) -> Option<usize> {
    topics
        .iter()
        .enumerate()
        .filter(|(_, (state, _))| *state == TopicState::InProgress)
        // The latest, and the first on the path of those worked on at the same moment.
        .max_by(|(a, (_, a_at)), (b, (_, b_at))| a_at.cmp(b_at).then_with(|| b.cmp(a)))
        .map(|(at, _)| at)
        .or_else(|| {
            topics
                .iter()
                .position(|(state, _)| *state == TopicState::NotStarted)
        })
}

/// A topic another comes after.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TopicRef {
    pub number: u32,
    pub slug: String,
    pub name: String,
}

/// One page of a lesson.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Part {
    /// The wiki page's slug.
    pub slug: String,
    pub title: String,
    /// The topic's overview, which comes first.
    pub overview: bool,
    /// Its read time in minutes, at least 1.
    pub minutes: u32,
    /// When the page was marked read, in milliseconds since the Unix epoch.
    pub read_at: Option<i64>,
}

/// A topic's lesson: its wiki pages.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Lesson {
    /// The topic's overview, then its other pages by their `order`; empty for a topic with no
    /// page.
    pub parts: Vec<Part>,
    /// The read time of all of it in minutes: its words over [`WORDS_PER_MINUTE`], at least 1;
    /// 0 without a page.
    pub minutes: u32,
    /// There is a page and every page is marked read.
    pub read: bool,
}

/// A topic of the path.
#[derive(Debug, Clone, PartialEq)]
pub struct PathTopic {
    /// Its place on the path, from 1.
    pub number: u32,
    /// What the address of its lesson has: its name as a slug, unique on the path.
    pub slug: String,
    pub name: String,
    /// The heading it is under; `None` when the path has no groups.
    pub group: Option<String>,
    /// The topics it comes after, in the order the path's file names them.
    pub builds_on: Vec<TopicRef>,
    pub lesson: Lesson,
    /// Every loaded problem whose main topic this is, in pack order, with the user's status.
    pub problems: Vec<ProblemSummary>,
    pub solved: usize,
    /// How many cards its deck has ([`Catalog::deck`]); 0 without one.
    pub cards: usize,
    /// How many of them are known: their last answer was right.
    pub known: usize,
    /// How many of them are due: their day has come, or their last answer was wrong.
    pub due: usize,
    pub state: TopicState,
    /// When it was last worked on, in milliseconds since the Unix epoch: the latest of a part of its
    /// lesson marked read, a Run or Submit of one of `problems` or a draft of one saved, and an
    /// answer to one of its cards. A problem counts for its main topic only, as it does in
    /// `state`. `None` when nothing was.
    pub worked_at: Option<i64>,
}

/// The learning path of a subject with the user's progress.
#[derive(Debug, Clone, PartialEq)]
pub struct LearningPath {
    /// The subject it teaches.
    pub subject: Subject,
    pub topics: Vec<PathTopic>,
    /// Where the user is, as an index of `topics` ([`current_topic`]): the topic in progress worked
    /// on last, else the first not started; `None` when every topic is done.
    pub current: Option<usize>,
}

/// A topic's slug for each name, each one different: a repeat gets `-2`, `-3`, …
fn unique_slugs<'a>(names: impl Iterator<Item = &'a str>) -> Vec<String> {
    let mut taken = HashSet::new();
    names
        .map(|name| {
            let base = topic_slug(name);
            let mut slug = base.clone();
            let mut n = 2;
            while !taken.insert(slug.clone()) {
                slug = format!("{base}-{n}");
                n += 1;
            }
            slug
        })
        .collect()
}

/// The minutes `words` take to read, at least 1.
fn minutes(words: usize) -> u32 {
    u32::try_from(words.div_ceil(WORDS_PER_MINUTE).max(1)).unwrap_or(u32::MAX)
}

impl Catalog {
    /// The path of `subject`: the first path file of a pack that teaches it.
    pub(super) fn listed_path(&self, subject: Subject) -> Option<&Listed> {
        self.paths.iter().find(|listed| listed.subject == subject)
    }

    /// Where a problem of the pack `pack` with this main topic comes on the learning paths: its
    /// subject, then the topic's index in the file of that subject's path. A topic the path does
    /// not have comes after all of those that it does.
    pub(super) fn path_place(&self, pack: &str, main_topic: Option<&str>) -> (Subject, usize) {
        let subject = self.subject_of(pack);
        let at = self
            .listed_path(subject)
            .zip(main_topic)
            .and_then(|(listed, main)| listed.path.topics.iter().position(|t| t.name == main))
            .unwrap_or(usize::MAX);
        (subject, at)
    }

    /// The learning path of `subject`: the topics of its first path in the file's order (which the
    /// file's check holds to be the order of its `after`), each with its lesson (its pages of the
    /// subject), its problems (those of the subject's packs) and the user's progress, and the
    /// current topic among them. Empty when no pack of the subject has a path.
    pub fn path(&self, store: &Store, subject: Subject) -> Result<LearningPath, StoreError> {
        let Some(listed) = self.listed_path(subject) else {
            return Ok(LearningPath {
                subject,
                topics: Vec::new(),
                current: None,
            });
        };
        let path = &listed.path;
        let slugs = unique_slugs(path.topics.iter().map(|t| t.name.as_str()));
        let reads = store.lesson_reads()?;
        let worked: BTreeMap<String, i64> = store
            .worked_on(LANGUAGE)?
            .into_iter()
            .map(|one| {
                let at = one.last_at();
                (one.slug, at)
            })
            .collect();
        let mut by_topic: BTreeMap<String, Vec<ProblemSummary>> = BTreeMap::new();
        let of_subject = self.subjects.get(&subject);
        for problem in store.search_problems(&SearchQuery::default(), None)? {
            if !of_subject.is_some_and(|packs| packs.contains(&problem.pack)) {
                continue;
            }
            if let Some(main) = problem.topics.first().cloned() {
                by_topic.entry(main).or_default().push(problem);
            }
        }
        let answers = store.card_answers()?;
        let today = if answers.is_empty() {
            None
        } else {
            Some(store.local_today()?)
        };
        let mut topics = Vec::with_capacity(path.topics.len());
        for (at, topic) in path.topics.iter().enumerate() {
            let parts: Vec<Part> = self
                .wiki
                .of_topic(subject, &topic.name)
                .map(|page| Part {
                    slug: page.summary.slug.clone(),
                    title: page.summary.title.clone(),
                    overview: page.summary.overview.is_some(),
                    minutes: minutes(page.words),
                    read_at: reads.get(&page.summary.slug).copied(),
                })
                .collect();
            let words: usize = self
                .wiki
                .of_topic(subject, &topic.name)
                .map(|page| page.words)
                .sum();
            let read = parts.iter().filter(|part| part.read_at.is_some()).count();
            let lesson = Lesson {
                minutes: if parts.is_empty() { 0 } else { minutes(words) },
                read: !parts.is_empty() && read == parts.len(),
                parts,
            };
            let problems = by_topic.remove(&topic.name).unwrap_or_default();
            let solved = problems
                .iter()
                .filter(|p| p.status == Status::Solved)
                .count();
            let started = problems.iter().filter(|p| p.status != Status::Todo).count();
            let deck = self.deck(subject, &topic_slug(&topic.name));
            let reviews: Vec<CardReview> = deck
                .into_iter()
                .flat_map(|deck| &deck.cards)
                .map(|card| match (answers.get(&card.id), today) {
                    (Some(answers), Some(today)) => cards::rule::review(answers, today),
                    // Never answered, and the same whatever the day.
                    _ => cards::rule::review(&[], Date::from_unix_ms(0)),
                })
                .collect();
            let state = TopicState::of(TopicCounts {
                parts: lesson.parts.len(),
                read,
                problems: problems.len(),
                solved,
                started,
                cards: reviews.len(),
                known: reviews.iter().filter(|card| card.known).count(),
                answered: reviews.iter().filter(|card| card.last.is_some()).count(),
            });
            let worked_at = lesson
                .parts
                .iter()
                .filter_map(|part| part.read_at)
                .chain(problems.iter().filter_map(|p| worked.get(&p.slug).copied()))
                .chain(
                    reviews
                        .iter()
                        .filter_map(|card| card.last.map(|when| when.at)),
                )
                .max();
            let builds_on = topic
                .after
                .iter()
                .filter_map(|before| {
                    let place = path.topics.iter().position(|t| &t.name == before)?;
                    Some(TopicRef {
                        number: place as u32 + 1,
                        slug: slugs[place].clone(),
                        name: before.clone(),
                    })
                })
                .collect();
            topics.push(PathTopic {
                number: at as u32 + 1,
                slug: slugs[at].clone(),
                name: topic.name.clone(),
                group: topic.group.clone(),
                builds_on,
                lesson,
                problems,
                solved,
                cards: reviews.len(),
                known: reviews.iter().filter(|card| card.known).count(),
                due: reviews
                    .iter()
                    .filter(|card| card.standing == cards::rule::Standing::Due)
                    .count(),
                state,
                worked_at,
            });
        }
        let states: Vec<(TopicState, Option<i64>)> =
            topics.iter().map(|t| (t.state, t.worked_at)).collect();
        Ok(LearningPath {
            subject,
            current: current_topic(&states),
            topics,
        })
    }

    /// `problems` in the learning path's order, each on its subject's path: subject by subject,
    /// then topic by topic, a topic's own order kept, and the problems of no topic of the path
    /// last in their subject. The sort is stable.
    pub(super) fn sort_by_path(&self, problems: &mut [ProblemSummary]) {
        problems.sort_by_key(|problem| {
            self.path_place(&problem.pack, problem.topics.first().map(String::as_str))
        });
    }
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    #[test]
    fn a_topic_is_done_when_its_lesson_is_read_and_every_problem_is_solved() {
        use TopicState::*;
        let of = |parts, read, problems, solved, started| {
            TopicState::of(TopicCounts {
                parts,
                read,
                problems,
                solved,
                started,
                ..TopicCounts::default()
            })
        };
        // A lesson and problems.
        assert_eq!(of(2, 0, 3, 0, 0), NotStarted);
        assert_eq!(of(2, 1, 3, 0, 0), InProgress);
        assert_eq!(of(2, 0, 3, 0, 1), InProgress);
        assert_eq!(of(2, 2, 3, 2, 3), InProgress);
        assert_eq!(of(2, 2, 3, 3, 3), Done);
        assert_eq!(of(2, 1, 3, 3, 3), InProgress);
        // A lesson and no problems (Big-O).
        assert_eq!(of(1, 0, 0, 0, 0), NotStarted);
        assert_eq!(of(1, 1, 0, 0, 0), Done);
        // Problems and no lesson.
        assert_eq!(of(0, 0, 2, 1, 2), InProgress);
        assert_eq!(of(0, 0, 2, 2, 2), Done);
        // Nothing at all is never done.
        assert_eq!(of(0, 0, 0, 0, 0), NotStarted);
    }

    #[test]
    fn a_system_design_topic_is_done_when_its_lesson_is_read_and_every_card_is_known() {
        use TopicState::*;
        let of = |parts, read, cards, known, answered| {
            TopicState::of(TopicCounts {
                parts,
                read,
                cards,
                known,
                answered,
                ..TopicCounts::default()
            })
        };
        assert_eq!(of(3, 0, 4, 0, 0), NotStarted);
        // An answer starts it, even a wrong one.
        assert_eq!(of(3, 0, 4, 0, 1), InProgress);
        assert_eq!(of(3, 1, 4, 0, 0), InProgress);
        assert_eq!(of(3, 3, 4, 3, 4), InProgress);
        assert_eq!(of(3, 2, 4, 4, 4), InProgress);
        assert_eq!(of(3, 3, 4, 4, 4), Done);
        // A deck and no lesson, a lesson and no deck.
        assert_eq!(of(0, 0, 2, 2, 2), Done);
        assert_eq!(of(2, 2, 0, 0, 0), Done);
    }

    #[test]
    fn the_current_topic_is_the_one_in_progress_worked_on_last_else_the_first_not_started() {
        use TopicState::*;
        assert_eq!(current_topic(&[]), None);
        assert_eq!(current_topic(&[(Done, Some(5)), (Done, None)]), None);
        assert_eq!(
            current_topic(&[(Done, Some(9)), (NotStarted, None), (NotStarted, None)]),
            Some(1)
        );
        assert_eq!(
            current_topic(&[(Done, Some(9)), (NotStarted, None), (InProgress, Some(1))]),
            Some(2)
        );
        // Of two in progress, the one worked on last, wherever it is on the path.
        assert_eq!(
            current_topic(&[(InProgress, Some(1)), (InProgress, Some(2))]),
            Some(1)
        );
        assert_eq!(
            current_topic(&[(InProgress, Some(3)), (InProgress, Some(2))]),
            Some(0)
        );
        // A done topic worked on later does not count.
        assert_eq!(
            current_topic(&[(InProgress, Some(1)), (Done, Some(7))]),
            Some(0)
        );
        // At the same moment, the first on the path; never worked on comes last.
        assert_eq!(
            current_topic(&[
                (NotStarted, None),
                (InProgress, Some(4)),
                (InProgress, Some(4))
            ]),
            Some(1)
        );
        assert_eq!(
            current_topic(&[(InProgress, None), (InProgress, Some(0))]),
            Some(1)
        );
        assert_eq!(
            current_topic(&[(InProgress, None), (InProgress, None)]),
            Some(0)
        );
    }

    #[test]
    fn a_name_becomes_a_slug() {
        assert_eq!(topic_slug("Heap / Priority Queue"), "heap-priority-queue");
        assert_eq!(topic_slug("Math & Geometry"), "math-and-geometry");
        assert_eq!(
            topic_slug("1-D Dynamic Programming"),
            "1-d-dynamic-programming"
        );
        assert_eq!(topic_slug("Big-O"), "big-o");
        assert_eq!(topic_slug(" ?! "), "topic");
        assert_eq!(
            unique_slugs(["A b", "a-b", "A  B"].into_iter()),
            ["a-b", "a-b-2", "a-b-3"]
        );
    }

    #[test]
    fn a_read_time_is_the_words_over_two_hundred_a_minute_and_at_least_one() {
        assert_eq!(minutes(0), 1);
        assert_eq!(minutes(1), 1);
        assert_eq!(minutes(200), 1);
        assert_eq!(minutes(201), 2);
        assert_eq!(minutes(1500), 8);
    }

    fn state() -> impl Strategy<Value = TopicState> {
        prop_oneof![
            Just(TopicState::NotStarted),
            Just(TopicState::InProgress),
            Just(TopicState::Done)
        ]
    }

    proptest! {
        /// The state follows its counts, whatever they are.
        #[test]
        fn a_state_follows_its_counts(
            parts in 0_usize..6,
            problems in 0_usize..8,
            read in 0_usize..6,
            solved in 0_usize..8,
            extra_started in 0_usize..8,
            cards in 0_usize..8,
            known in 0_usize..8,
            extra_answered in 0_usize..8,
        ) {
            let read = read.min(parts);
            let solved = solved.min(problems);
            let started = (solved + extra_started).min(problems);
            let known = known.min(cards);
            let answered = (known + extra_answered).min(cards);
            let state = TopicState::of(TopicCounts {
                parts, read, problems, solved, started, cards, known, answered,
            });
            let everything = parts + problems + cards > 0
                && read == parts
                && solved == problems
                && known == cards;
            prop_assert_eq!(state == TopicState::Done, everything);
            if state == TopicState::NotStarted {
                prop_assert!(read == 0 && started == 0 && answered == 0);
            }
            if state == TopicState::InProgress {
                prop_assert!(!everything && (read > 0 || started > 0 || answered > 0));
            }
        }

        /// Whenever a topic is in progress, the current topic is in progress and none in progress
        /// was worked on later (nor at the same moment and earlier on the path); else it is the
        /// first not started, and none exactly when every topic is done.
        #[test]
        fn the_current_topic_is_the_one_in_progress_worked_on_last(
            topics in proptest::collection::vec((state(), proptest::option::of(0_i64..6)), 0..20)
        ) {
            let states: Vec<TopicState> = topics.iter().map(|(state, _)| *state).collect();
            match current_topic(&topics) {
                None => prop_assert!(states.iter().all(|s| *s == TopicState::Done)),
                Some(at) if states.contains(&TopicState::InProgress) => {
                    let (state, worked_at) = topics[at];
                    prop_assert_eq!(state, TopicState::InProgress);
                    for (other, (state, other_at)) in topics.iter().enumerate() {
                        if *state == TopicState::InProgress {
                            prop_assert!(*other_at <= worked_at);
                            if other < at {
                                prop_assert!(*other_at < worked_at);
                            }
                        }
                    }
                }
                Some(at) => {
                    prop_assert_eq!(states[at], TopicState::NotStarted);
                    prop_assert!(states[..at].iter().all(|s| *s == TopicState::Done));
                }
            }
        }

        /// Slugs are unique, and each is made of lowercase letters, digits and dashes only.
        #[test]
        fn slugs_are_unique_and_plain(names in proptest::collection::vec("[ -~]{0,12}", 0..12)) {
            let slugs = unique_slugs(names.iter().map(String::as_str));
            let distinct: HashSet<&String> = slugs.iter().collect();
            prop_assert_eq!(distinct.len(), slugs.len());
            for slug in &slugs {
                prop_assert!(!slug.is_empty());
                prop_assert!(slug.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'));
                prop_assert!(!slug.starts_with('-') && !slug.ends_with('-') && !slug.contains("--"));
            }
        }
    }
}
