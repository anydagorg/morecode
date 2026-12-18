//! `quizzes/<slug>.toml`: a quiz on one topic, multiple-choice questions each with one right
//! choice and why it is right (S8).

use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::QUIZZES_DIR;
use super::load::{Diagnostic, toml_reason};
use super::manifest::is_slug;

/// The fewest choices a question has.
pub const MIN_CHOICES: usize = 2;
/// The most choices a question has: the app letters them A to F.
pub const MAX_CHOICES: usize = 6;

/// The contents of one `quizzes/<slug>.toml`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Quiz {
    /// What the quiz is called (`Choosing a cache`).
    pub title: String,
    /// The topic it is on, exactly as the pack's learning path names it (`Caching`).
    pub topic: String,
    /// The questions, in the order they are asked.
    pub questions: Vec<Question>,
}

/// One question of a quiz.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Question {
    /// What is asked, in Markdown.
    pub question: String,
    /// The choices, in the order they are shown; exactly one is right.
    pub choices: Vec<Choice>,
    /// Why the right choice is right, in Markdown: shown once the question is answered.
    pub why: String,
    /// The lesson part it links to, as a wiki page's slug with an optional `#section`
    /// (`cache-eviction#least-recently-used`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<String>,
}

/// One choice of a question.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Choice {
    /// What it says, in Markdown.
    pub text: String,
    /// Whether it is the right one.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub right: bool,
}

/// A valid quiz of a pack.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuizFile {
    /// The file's name without `.toml` (`choosing-a-cache`).
    pub slug: String,
    /// The file's contents.
    pub quiz: Quiz,
}

impl Question {
    /// The index of the right choice, from 0. A valid question has exactly one.
    pub fn answer(&self) -> Option<usize> {
        self.choices.iter().position(|choice| choice.right)
    }

    /// The wiki page `part` names, without its `#section`.
    pub fn part_page(&self) -> Option<&str> {
        self.part
            .as_deref()
            .map(|part| part.split_once('#').map_or(part, |(page, _)| page))
    }
}

impl Quiz {
    /// Parses a quiz file's text. Unknown keys are an error.
    pub fn parse(text: &str) -> Result<Quiz, toml::de::Error> {
        toml::from_str(text)
    }

    /// Every rule this quiz breaks, as reasons; empty when it is valid. A question is named by its
    /// number, from 1. Whether the topic and the parts exist is not checked here: they may be in
    /// another pack.
    pub fn errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.title.trim().is_empty() {
            errors.push("title is empty".to_owned());
        }
        if self.topic.trim().is_empty() {
            errors.push("topic is empty".to_owned());
        }
        if self.questions.is_empty() {
            errors.push("has no questions".to_owned());
        }
        for (at, question) in self.questions.iter().enumerate() {
            let n = at + 1;
            if question.question.trim().is_empty() {
                errors.push(format!("question {n}: `question` is empty"));
            }
            if question.why.trim().is_empty() {
                errors.push(format!(
                    "question {n}: `why` is empty; say why the right choice is right"
                ));
            }
            let count = question.choices.len();
            if !(MIN_CHOICES..=MAX_CHOICES).contains(&count) {
                errors.push(format!(
                    "question {n}: has {count} choices; a question has {MIN_CHOICES} to \
                     {MAX_CHOICES}"
                ));
            }
            for (c, choice) in question.choices.iter().enumerate() {
                if choice.text.trim().is_empty() {
                    errors.push(format!("question {n}: choice {} is empty", c + 1));
                } else if question.choices[..c]
                    .iter()
                    .any(|before| before.text.trim() == choice.text.trim())
                {
                    errors.push(format!(
                        "question {n}: choice {} says what another choice says",
                        c + 1
                    ));
                }
            }
            let right: Vec<String> = (1..)
                .zip(&question.choices)
                .filter(|(_, choice)| choice.right)
                .map(|(c, _)| c.to_string())
                .collect();
            match right.len() {
                1 => {}
                0 if count > 0 => errors.push(format!(
                    "question {n}: has no right choice; mark the one right choice with \
                     `right = true`"
                )),
                0 => {}
                _ => errors.push(format!(
                    "question {n}: has {} right choices ({}); a question has exactly one",
                    right.len(),
                    right.join(", ")
                )),
            }
            if let Some(part) = &question.part {
                let (page, section) = match part.split_once('#') {
                    Some((page, section)) => (page, Some(section)),
                    None => (part.as_str(), None),
                };
                if !is_slug(page) || section.is_some_and(|s| s.trim().is_empty()) {
                    errors.push(format!(
                        "question {n}: part `{part}` is not a wiki page's slug, with an optional \
                         `#section`"
                    ));
                }
            }
        }
        errors
    }
}

/// Reads `quizzes/`, which a pack need not have: every valid quiz, by slug. What is wrong is added
/// to `diagnostics`, and a quiz with anything wrong is left out.
pub(super) fn load_quizzes(root: &Path, diagnostics: &mut Vec<Diagnostic>) -> Vec<QuizFile> {
    let dir = Path::new(QUIZZES_DIR);
    let mut report = |path: &Path, reason: String| {
        diagnostics.push(Diagnostic {
            path: path.to_owned(),
            reason,
        });
    };
    let listed = fs::read_dir(root.join(dir)).and_then(|entries| {
        entries
            .map(|entry| entry.map(|entry| entry.file_name()))
            .collect::<io::Result<Vec<_>>>()
    });
    let mut names = match listed {
        Ok(names) => names,
        Err(error) => {
            if error.kind() != io::ErrorKind::NotFound {
                report(dir, format!("cannot read: {error}"));
            }
            return Vec::new();
        }
    };
    names.retain(|name| !name.as_encoded_bytes().starts_with(b"."));
    names.sort();
    let mut quizzes = Vec::new();
    for name in names {
        let path = dir.join(&name);
        let slug = name.to_str().and_then(|n| n.strip_suffix(".toml"));
        // Only a regular file is read: reading a pipe would block.
        let Some(slug) = slug.filter(|slug| is_slug(slug) && root.join(&path).is_file()) else {
            report(
                &path,
                "quizzes/ holds one file per quiz, `<slug>.toml`".to_owned(),
            );
            continue;
        };
        let text = match fs::read_to_string(root.join(&path)) {
            Ok(text) => text,
            Err(error) => {
                report(&path, format!("cannot read: {error}"));
                continue;
            }
        };
        match Quiz::parse(&text) {
            Ok(quiz) => {
                let errors = quiz.errors();
                if errors.is_empty() {
                    quizzes.push(QuizFile {
                        slug: slug.to_owned(),
                        quiz,
                    });
                }
                for reason in errors {
                    report(&path, reason);
                }
            }
            Err(error) => report(&path, toml_reason(&text, &error, 0)),
        }
    }
    quizzes
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    fn question(rights: &[bool]) -> Question {
        Question {
            question: "Which?".to_owned(),
            choices: rights
                .iter()
                .enumerate()
                .map(|(at, &right)| Choice {
                    text: format!("choice {at}"),
                    right,
                })
                .collect(),
            why: "Because.".to_owned(),
            part: None,
        }
    }

    fn quiz(questions: Vec<Question>) -> Quiz {
        Quiz {
            title: "A quiz".to_owned(),
            topic: "Caching".to_owned(),
            questions,
        }
    }

    #[test]
    fn a_quiz_parses_from_its_file() {
        let text = r#"
title = "Choosing a cache"
topic = "Caching"

[[questions]]
question = "What does a cache trade?"
choices = [
  { text = "Freshness for speed", right = true },
  { text = "Speed for freshness" },
]
why = "A copy is quicker to read, and may be out of date."
part = "caching#when-it-helps"
"#;
        let quiz = Quiz::parse(text).unwrap();
        assert_eq!(quiz.errors(), Vec::<String>::new());
        let question = &quiz.questions[0];
        assert_eq!(question.answer(), Some(0));
        assert_eq!(question.part_page(), Some("caching"));
        assert!(
            Quiz::parse(&text.replace("why =", "because ="))
                .unwrap_err()
                .message()
                .contains("unknown field")
        );
    }

    #[test]
    fn a_question_has_exactly_one_right_choice() {
        let none = quiz(vec![question(&[false, false, false])]);
        assert_eq!(
            none.errors(),
            ["question 1: has no right choice; mark the one right choice with `right = true`"]
        );
        let two = quiz(vec![
            question(&[true, false]),
            question(&[true, false, true]),
        ]);
        assert_eq!(
            two.errors(),
            ["question 2: has 2 right choices (1, 3); a question has exactly one"]
        );
    }

    #[test]
    fn the_rest_of_a_quiz_is_checked_too() {
        let mut bad = quiz(vec![question(&[true])]);
        bad.title = " ".to_owned();
        bad.topic = String::new();
        bad.questions[0].why = String::new();
        bad.questions[0].part = Some("Not A Slug".to_owned());
        assert_eq!(
            bad.errors(),
            [
                "title is empty",
                "topic is empty",
                "question 1: `why` is empty; say why the right choice is right",
                "question 1: has 1 choices; a question has 2 to 6",
                "question 1: part `Not A Slug` is not a wiki page's slug, with an optional \
                 `#section`",
            ]
        );
        assert_eq!(quiz(Vec::new()).errors(), ["has no questions"]);
        let mut same = quiz(vec![question(&[true, false])]);
        same.questions[0].choices[1].text = "choice 0 ".to_owned();
        assert_eq!(
            same.errors(),
            ["question 1: choice 2 says what another choice says"]
        );
    }

    proptest! {
        /// A question with a sound number of choices is valid exactly when one of them is right.
        #[test]
        fn one_right_choice_is_what_makes_a_question_valid(
            rights in proptest::collection::vec(any::<bool>(), MIN_CHOICES..=MAX_CHOICES)
        ) {
            let quiz = quiz(vec![question(&rights)]);
            let right = rights.iter().filter(|&&r| r).count();
            prop_assert_eq!(quiz.errors().is_empty(), right == 1);
            if right == 1 {
                prop_assert_eq!(quiz.questions[0].answer(), rights.iter().position(|&r| r));
            }
        }
    }
}
