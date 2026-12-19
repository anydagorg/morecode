//! The packs' quizzes (S8), resolved once every pack has loaded: a quiz is on a topic of its
//! subject's paths and links to wiki pages, which may be in another pack. The catalog holds them
//! whole, as they are small, and scores an attempt against them.
//!
//! A quiz is practice only: it never changes a topic's state ([`TopicState`](super::TopicState))
//! and never comes back in Review. Its best score is the store's ([`QuizRecord`]).

use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Question, QuizFile, Subject};

use super::{Catalog, Diagnostic};
use crate::store::{QuizAttempt, QuizRecord, Store, StoreError, fold};

/// A quiz a pack ships, whose topic is on a path of its subject. Read-only.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PackQuiz {
    /// The file's name without `.toml`, unique across packs.
    pub slug: String,
    /// The pack it comes from.
    pub pack: String,
    /// What its pack teaches.
    pub subject: Subject,
    pub title: String,
    /// The topic it is on, as the path names it.
    pub topic: String,
    /// The questions, in order. A `part` that no pack has is left out.
    pub questions: Vec<Question>,
}

impl PackQuiz {
    /// How many questions it has.
    pub fn len(&self) -> u32 {
        u32::try_from(self.questions.len()).unwrap_or(u32::MAX)
    }

    /// Whether it has no question; a valid quiz has some.
    pub fn is_empty(&self) -> bool {
        self.questions.is_empty()
    }
}

/// A quiz as a list shows it, with the user's attempts at it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuizSummary {
    pub slug: String,
    pub pack: String,
    pub subject: Subject,
    pub title: String,
    pub topic: String,
    /// How many questions it has.
    pub questions: u32,
    /// The lesson part it belongs to: the wiki page every one of its questions links to (a link's
    /// `#section` aside); `None` when one links to no page or two link to different ones (P5).
    pub part: Option<String>,
    /// What the attempts come to; `None` when it was never taken.
    pub record: Option<QuizRecord>,
}

impl QuizSummary {
    /// Whether its best attempt passed.
    pub fn passed(&self) -> bool {
        self.record.as_ref().is_some_and(|r| r.best.passed())
    }
}

/// One question of an attempt, checked.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Checked {
    /// The choice picked, from 0.
    pub chosen: u32,
    /// The right choice, from 0.
    pub answer: u32,
    /// Why the right choice is right.
    pub why: String,
    /// The lesson part it links to: a wiki page's slug, with an optional `#section`.
    pub part: Option<String>,
}

impl Checked {
    /// Whether the choice picked is the right one.
    pub fn right(&self) -> bool {
        self.chosen == self.answer
    }
}

/// An attempt at a quiz, scored and recorded.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Taken {
    pub quiz: QuizSummary,
    /// This attempt.
    pub attempt: QuizAttempt,
    /// Each question, checked, in the quiz's order.
    pub results: Vec<Checked>,
    /// Whether this attempt is the best now and beat an earlier one.
    pub new_best: bool,
}

/// Why answers were refused.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AnswerError {
    #[error("there is no quiz `{0}`")]
    UnknownQuiz(String),

    #[error("the quiz has {questions} questions, and {given} answers were given: answer each once")]
    Count { given: usize, questions: u32 },

    #[error("the quiz has {questions} questions; there is no question {number}")]
    NoQuestion { number: u32, questions: u32 },

    #[error("question {number} has {choices} choices, from 0 to {}; there is no choice {choice}", .choices - 1)]
    NoChoice {
        number: u32,
        choice: u32,
        choices: u32,
    },
}

/// Why an attempt was not recorded.
#[derive(Debug, thiserror::Error)]
pub enum TakeError {
    #[error(transparent)]
    Answers(#[from] AnswerError),

    #[error(transparent)]
    Store(#[from] StoreError),
}

/// Checks `chosen` against the question `at` (from 0) of `quiz`.
fn check(quiz: &PackQuiz, at: usize, chosen: u32) -> Result<Checked, AnswerError> {
    let question = quiz.questions.get(at).ok_or(AnswerError::NoQuestion {
        number: u32::try_from(at + 1).unwrap_or(u32::MAX),
        questions: quiz.len(),
    })?;
    let choices = u32::try_from(question.choices.len()).unwrap_or(u32::MAX);
    if chosen >= choices {
        return Err(AnswerError::NoChoice {
            number: u32::try_from(at + 1).unwrap_or(u32::MAX),
            choice: chosen,
            choices,
        });
    }
    Ok(Checked {
        chosen,
        // A valid question has exactly one right choice.
        answer: question.answer().map_or(0, |at| at as u32),
        why: question.why.clone(),
        part: question.part.clone(),
    })
}

/// `quiz` as a list shows it, with `record`.
fn summary_of(quiz: &PackQuiz, record: Option<QuizRecord>) -> QuizSummary {
    QuizSummary {
        slug: quiz.slug.clone(),
        pack: quiz.pack.clone(),
        subject: quiz.subject,
        title: quiz.title.clone(),
        topic: quiz.topic.clone(),
        questions: quiz.len(),
        part: part_of(quiz),
        record,
    }
}

/// The page every question of `quiz` links to, if they all link to the same one.
fn part_of(quiz: &PackQuiz) -> Option<String> {
    fn page(question: &Question) -> Option<&str> {
        question
            .part
            .as_deref()
            .map(|part| part.split_once('#').map_or(part, |(page, _)| page))
    }
    let first = page(quiz.questions.first()?)?;
    quiz.questions
        .iter()
        .all(|question| page(question) == Some(first))
        .then(|| first.to_owned())
}

/// What a pack brings: its directory, name, subject and valid quizzes.
pub(super) struct Source<'a> {
    pub dir: &'a Path,
    pub pack: &'a str,
    pub subject: Subject,
    pub quizzes: &'a [QuizFile],
}

/// The quizzes of `packs`, in their load order. A slug belongs to the first pack to use it. A quiz
/// whose topic is on no path of its subject (`topics`) is left out; a part no pack has (`page`
/// says) is left out of its question. Each is added to `diagnostics`.
pub(super) fn resolve<'a>(
    packs: impl IntoIterator<Item = Source<'a>>,
    topics: &BTreeSet<(Subject, &str)>,
    page: impl Fn(&str) -> bool,
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<PackQuiz> {
    let mut taken_by: BTreeMap<&str, &str> = BTreeMap::new();
    let mut found = Vec::new();
    for source in packs {
        for file in source.quizzes {
            let path: PathBuf = Path::new(pack::QUIZZES_DIR).join(format!("{}.toml", file.slug));
            let mut report = |reason: String| {
                diagnostics.push(Diagnostic {
                    pack_dir: source.dir.to_owned(),
                    path: path.clone(),
                    reason,
                });
            };
            if let Some(owner) = taken_by.get(file.slug.as_str()) {
                report(format!(
                    "skipped: the pack `{owner}` already has a quiz `{}`",
                    file.slug
                ));
                continue;
            }
            let quiz = &file.quiz;
            if !topics.contains(&(source.subject, quiz.topic.as_str())) {
                report(format!(
                    "skipped: topic `{}` is on no learning path of {}; name a topic of a \
                     roadmap of the subject",
                    quiz.topic,
                    source.subject.name()
                ));
                continue;
            }
            taken_by.insert(&file.slug, source.pack);
            let mut questions = quiz.questions.clone();
            for (n, question) in (1..).zip(&mut questions) {
                if let Some(page_slug) = question.part_page()
                    && !page(page_slug)
                {
                    report(format!(
                        "question {n}: left out the link to `{page_slug}`: no pack has that \
                         wiki page"
                    ));
                    question.part = None;
                }
            }
            found.push(PackQuiz {
                slug: file.slug.clone(),
                pack: source.pack.to_owned(),
                subject: source.subject,
                title: quiz.title.clone(),
                topic: quiz.topic.clone(),
                questions,
            });
        }
    }
    found
}

impl Catalog {
    /// Every quiz, in the order its packs loaded, then by slug.
    pub fn pack_quizzes(&self) -> &[PackQuiz] {
        &self.quizzes
    }

    /// The quiz `slug`; `None` when no pack has it.
    pub fn quiz(&self, slug: &str) -> Option<&PackQuiz> {
        self.quizzes.iter().find(|quiz| quiz.slug == slug)
    }

    /// The quizzes of `subject` (all of them when `None`) on the topic named `topic` (in any case;
    /// every topic when `None`), with the user's attempts: subject by subject, topic by topic in
    /// the learning path's order, then as their packs loaded.
    pub fn quizzes(
        &self,
        store: &Store,
        subject: Option<Subject>,
        topic: Option<&str>,
    ) -> Result<Vec<QuizSummary>, StoreError> {
        let mut records = store.quiz_records()?;
        let topic = topic.map(fold);
        let mut found: Vec<(Subject, usize, usize, QuizSummary)> = self
            .quizzes
            .iter()
            .enumerate()
            .filter(|(_, quiz)| subject.is_none_or(|s| s == quiz.subject))
            .filter(|(_, quiz)| topic.as_ref().is_none_or(|t| *t == fold(&quiz.topic)))
            .map(|(at, quiz)| {
                let place = self.topic_place(quiz.subject, &quiz.topic);
                let summary = summary_of(quiz, records.remove(&quiz.slug));
                (quiz.subject, place, at, summary)
            })
            .collect();
        found.sort_by_key(|(subject, place, at, _)| (*subject, *place, *at));
        Ok(found.into_iter().map(|(.., summary)| summary).collect())
    }

    /// The quiz `slug` as a list shows it; `None` when no pack has it.
    pub fn quiz_summary(
        &self,
        store: &Store,
        slug: &str,
    ) -> Result<Option<QuizSummary>, StoreError> {
        let Some(quiz) = self.quiz(slug) else {
            return Ok(None);
        };
        let record = QuizRecord::of(&store.quiz_attempts(slug)?);
        Ok(Some(summary_of(quiz, record)))
    }

    /// Checks one answer, `chosen` for question `number` (from 1) of the quiz `slug`, without
    /// recording anything: the right choice, and why.
    pub fn check_answer(
        &self,
        slug: &str,
        number: u32,
        chosen: u32,
    ) -> Result<Checked, AnswerError> {
        let quiz = self
            .quiz(slug)
            .ok_or_else(|| AnswerError::UnknownQuiz(slug.to_owned()))?;
        let at = (number as usize)
            .checked_sub(1)
            .ok_or(AnswerError::NoQuestion {
                number,
                questions: quiz.len(),
            })?;
        check(quiz, at, chosen)
    }

    /// Scores `answers` (the choice picked for each question, from 0) against the quiz `slug` and
    /// records the attempt. Every question is answered once, or nothing is recorded.
    pub fn take_quiz(
        &self,
        store: &Store,
        slug: &str,
        answers: &[u32],
    ) -> Result<Taken, TakeError> {
        let quiz = self
            .quiz(slug)
            .ok_or_else(|| AnswerError::UnknownQuiz(slug.to_owned()))?;
        if answers.len() != quiz.questions.len() {
            return Err(AnswerError::Count {
                given: answers.len(),
                questions: quiz.len(),
            }
            .into());
        }
        let results = answers
            .iter()
            .enumerate()
            .map(|(at, &chosen)| check(quiz, at, chosen))
            .collect::<Result<Vec<_>, _>>()?;
        let score = results.iter().filter(|checked| checked.right()).count() as u32;
        let before = QuizRecord::of(&store.quiz_attempts(slug)?);
        let attempt = store.record_quiz_attempt(slug, answers, score, quiz.len())?;
        let new_best = before
            .as_ref()
            .is_some_and(|record| attempt.beats(&record.best));
        let record = QuizRecord::of(&store.quiz_attempts(slug)?);
        Ok(Taken {
            quiz: summary_of(quiz, record),
            attempt,
            results,
            new_best,
        })
    }

    /// Where the topic `name` comes on the learning path of `subject`; after every topic of it
    /// when it is not on that path.
    fn topic_place(&self, subject: Subject, name: &str) -> usize {
        self.listed_path(subject)
            .and_then(|listed| listed.topics().iter().position(|topic| *topic == name))
            .unwrap_or(usize::MAX)
    }
}

#[cfg(test)]
mod tests {
    use morecode_judge::pack::{Choice, Question, Subject};

    use super::{PackQuiz, part_of};

    fn quiz(parts: &[Option<&str>]) -> PackQuiz {
        PackQuiz {
            slug: "q".into(),
            pack: "p".into(),
            subject: Subject::SystemDesign,
            title: "Q".into(),
            topic: "Foundations".into(),
            questions: parts
                .iter()
                .map(|part| Question {
                    question: "?".into(),
                    choices: vec![Choice {
                        text: "a".into(),
                        right: true,
                    }],
                    why: "because".into(),
                    part: part.map(str::to_owned),
                })
                .collect(),
        }
    }

    #[test]
    fn a_quiz_belongs_to_the_part_every_question_links_to() {
        let networking = Some("networking");
        let section = Some("networking#tcp-and-udp");
        assert_eq!(
            part_of(&quiz(&[networking, section])).as_deref(),
            Some("networking")
        );
        assert_eq!(part_of(&quiz(&[networking, Some("api-design")])), None);
        assert_eq!(part_of(&quiz(&[networking, None])), None);
        assert_eq!(part_of(&quiz(&[None])), None);
        assert_eq!(part_of(&quiz(&[])), None);
    }
}
