//! The learning path of a subject: the topics of the first path a pack of that subject has (a file
//! of its `roadmaps/`), in the file's order, each with its lesson (the topic's wiki pages of the
//! subject), its problems (those of the subject's packs) and where the user is on both.

use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};

use morecode_judge::pack::{ROADMAPS_DIR, Roadmap, RoadmapFile, Subject};

use super::{Catalog, ProblemSummary, SearchQuery, Status};
use crate::progress::LANGUAGE;
use crate::store::{Store, StoreError};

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

/// How far the user is on a topic: its lesson and its problems (M10).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TopicState {
    /// Neither the lesson nor a problem has been started.
    NotStarted,
    /// Something is started and the topic is not done.
    InProgress,
    /// The lesson is read and every problem is solved.
    Done,
}

impl TopicState {
    /// The state of a topic with `parts` lesson pages, `read` of them marked read, and `problems`
    /// problems, `solved` of them solved and `started` of them not untouched (attempted or
    /// solved).
    ///
    /// - It is **done** when it has a lesson or a problem, every page is read and every problem is
    ///   solved. A topic with no lesson has nothing to read, and one with no problem nothing to
    ///   solve; one with neither is never done.
    /// - It is **in progress** when it is not done and a page is read or a problem is started.
    /// - Otherwise it is **not started**.
    pub fn of(parts: usize, read: usize, problems: usize, solved: usize, started: usize) -> Self {
        let has_something = parts + problems > 0;
        if has_something && read == parts && solved == problems {
            Self::Done
        } else if read > 0 || started > 0 {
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
    pub state: TopicState,
    /// When it was last worked on, in milliseconds since the Unix epoch: the latest of a part of its
    /// lesson marked read, and a Run or Submit of one of `problems` or a draft of one saved. A
    /// problem counts for its main topic only, as it does in `state`. `None` when nothing was.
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

/// `Heap / Priority Queue` as `heap-priority-queue`, `Math & Geometry` as `math-and-geometry`.
pub fn topic_slug(name: &str) -> String {
    let mut slug = String::new();
    let mut gap = false;
    for ch in name
        .replace('&', " and ")
        .chars()
        .flat_map(char::to_lowercase)
    {
        if ch.is_alphanumeric() {
            if gap && !slug.is_empty() {
                slug.push('-');
            }
            gap = false;
            slug.push(ch);
        } else {
            gap = true;
        }
    }
    if slug.is_empty() {
        slug.push_str("topic");
    }
    slug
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

    /// Where a problem of the pack `pack` with this main topic comes on its subject's learning
    /// path: the topic's index in the path's file. A topic the path does not have comes after all
    /// of those that it does.
    pub(super) fn path_place(&self, pack: &str, main_topic: Option<&str>) -> usize {
        let Some(listed) = self.listed_path(self.subject_of(pack)) else {
            return usize::MAX;
        };
        main_topic
            .and_then(|main| listed.path.topics.iter().position(|t| t.name == main))
            .unwrap_or(usize::MAX)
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
            let state = TopicState::of(lesson.parts.len(), read, problems.len(), solved, started);
            let worked_at = lesson
                .parts
                .iter()
                .filter_map(|part| part.read_at)
                .chain(problems.iter().filter_map(|p| worked.get(&p.slug).copied()))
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

    /// `problems` in the learning path's order, each on its subject's path: topic by topic, a
    /// topic's own order kept, and the problems of no topic of the path last. The sort is stable.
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
        // A lesson and problems.
        assert_eq!(TopicState::of(2, 0, 3, 0, 0), NotStarted);
        assert_eq!(TopicState::of(2, 1, 3, 0, 0), InProgress);
        assert_eq!(TopicState::of(2, 0, 3, 0, 1), InProgress);
        assert_eq!(TopicState::of(2, 2, 3, 2, 3), InProgress);
        assert_eq!(TopicState::of(2, 2, 3, 3, 3), Done);
        assert_eq!(TopicState::of(2, 1, 3, 3, 3), InProgress);
        // A lesson and no problems (Big-O).
        assert_eq!(TopicState::of(1, 0, 0, 0, 0), NotStarted);
        assert_eq!(TopicState::of(1, 1, 0, 0, 0), Done);
        // Problems and no lesson.
        assert_eq!(TopicState::of(0, 0, 2, 1, 2), InProgress);
        assert_eq!(TopicState::of(0, 0, 2, 2, 2), Done);
        // Nothing at all is never done.
        assert_eq!(TopicState::of(0, 0, 0, 0, 0), NotStarted);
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
        ) {
            let read = read.min(parts);
            let solved = solved.min(problems);
            let started = (solved + extra_started).min(problems);
            let state = TopicState::of(parts, read, problems, solved, started);
            let everything = parts + problems > 0 && read == parts && solved == problems;
            prop_assert_eq!(state == TopicState::Done, everything);
            if state == TopicState::NotStarted {
                prop_assert!(read == 0 && started == 0);
            }
            if state == TopicState::InProgress {
                prop_assert!(!everything && (read > 0 || started > 0));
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
