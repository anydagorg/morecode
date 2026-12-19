//! Quizzes (S8): the sample pack's quiz, scored against its answers, the best score across
//! attempts and the pass line; a quiz leaves the topics and the review queue as they are; a bad
//! quiz is left out with a clear message.

mod catalog_common;

use std::path::{Path, PathBuf};

use catalog_common::{World, write};
use morecode_core::catalog::{AnswerError, Catalog, PackDirs, Subject, TakeError, TopicState};
use morecode_core::{cards, reviews};

/// The right choice of each question of the sample pack's `choosing-a-cache`, from 0.
const RIGHT: [u32; 10] = [0, 1, 2, 0, 1, 2, 1, 0, 2, 1];

fn dev_packs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs")
}

/// The catalog of `world` with the development packs, as a debug build loads it.
fn with_dev(world: &World) -> Catalog {
    let dirs = PackDirs {
        bundled: None,
        dev: Some(dev_packs()),
        user: world.user(),
    };
    Catalog::load(dirs, &world.store).unwrap()
}

/// The right answers, but `wrong` of them, from the first, each one choice off.
fn answers(wrong: usize) -> Vec<u32> {
    RIGHT
        .iter()
        .enumerate()
        .map(|(at, &right)| if at < wrong { (right + 1) % 3 } else { right })
        .collect()
}

#[test]
fn the_sample_pack_has_one_quiz_of_ten_questions_on_caching() {
    let world = World::new();
    let catalog = with_dev(&world);
    assert_eq!(catalog.diagnostics(), []);
    let quizzes = catalog
        .quizzes(&world.store, Some(Subject::SystemDesign), None)
        .unwrap();
    let [quiz] = &quizzes[..] else {
        panic!("{quizzes:#?}");
    };
    assert_eq!(quiz.slug, "choosing-a-cache");
    assert_eq!(quiz.title, "Choosing a cache");
    assert_eq!(quiz.topic, "Caching");
    assert_eq!(quiz.subject, Subject::SystemDesign);
    assert_eq!(quiz.questions, 10);
    // Its questions link to several parts: it belongs to none (P5).
    assert_eq!(quiz.part, None);
    assert_eq!(quiz.record, None);
    assert!(!quiz.passed());

    // By topic, in any case; and of no other subject or topic.
    let on = |topic| catalog.quizzes(&world.store, None, Some(topic)).unwrap();
    assert_eq!(on("caching").len(), 1);
    assert!(on("Requirements").is_empty());
    assert!(
        catalog
            .quizzes(&world.store, Some(Subject::Algorithms), None)
            .unwrap()
            .is_empty()
    );
    // Every question's right choice is the one this test takes for it.
    let held = catalog.quiz("choosing-a-cache").unwrap();
    let rights: Vec<u32> = held
        .questions
        .iter()
        .map(|q| q.answer().unwrap() as u32)
        .collect();
    assert_eq!(rights, RIGHT);
}

#[test]
fn an_attempt_is_scored_and_the_best_score_is_kept() {
    let world = World::new();
    let catalog = with_dev(&world);
    let take = |answers: &[u32]| {
        catalog
            .take_quiz(&world.store, "choosing-a-cache", answers)
            .unwrap()
    };

    // 7 of 10 does not pass.
    let seven = take(&answers(3));
    assert_eq!((seven.attempt.score, seven.attempt.questions), (7, 10));
    assert!(!seven.attempt.passed());
    assert!(!seven.quiz.passed());
    assert!(!seven.new_best);
    let rights: Vec<bool> = seven.results.iter().map(|r| r.right()).collect();
    assert_eq!(
        rights,
        [
            false, false, false, true, true, true, true, true, true, true
        ]
    );
    assert_eq!(seven.results[0].chosen, 1);
    assert_eq!(seven.results[0].answer, 0);
    assert!(seven.results[0].why.starts_with("A cache holds copies"));
    assert_eq!(
        seven.results[1].part.as_deref(),
        Some("caching#when-it-helps")
    );

    // 8 of 10 passes, and is the best now.
    let eight = take(&answers(2));
    assert_eq!(eight.attempt.score, 8);
    assert!(eight.attempt.passed());
    assert!(eight.new_best);
    let record = eight.quiz.record.as_ref().unwrap();
    assert_eq!((record.attempts, record.best.score), (2, 8));
    assert!(eight.quiz.passed());

    // A worse attempt after it leaves the best score, and the pass, as they were.
    let worse = take(&answers(6));
    assert_eq!(worse.attempt.score, 4);
    assert!(!worse.new_best);
    let record = worse.quiz.record.as_ref().unwrap();
    assert_eq!(
        (record.attempts, record.best.score, record.last.score),
        (3, 8, 4)
    );
    assert_eq!(record.best.id, eight.attempt.id);
    assert!(worse.quiz.passed());

    // Every right is 10 of 10, and the best.
    let all = take(&RIGHT);
    assert_eq!(all.attempt.score, 10);
    assert!(all.new_best);

    // The list says the same, and so does the store after a reload.
    let catalog = with_dev(&world);
    let listed = catalog.quizzes(&world.store, None, None).unwrap();
    let record = listed[0].record.as_ref().unwrap();
    assert_eq!((record.attempts, record.best.score), (4, 10));
    assert_eq!(record.best.answers, RIGHT);
    assert!(listed[0].passed());
    let attempts = world.store.quiz_attempts("choosing-a-cache").unwrap();
    let scores: Vec<u32> = attempts.iter().map(|a| a.score).collect();
    assert_eq!(scores, [7, 8, 4, 10]);
}

#[test]
fn answers_that_do_not_fit_the_quiz_are_refused_and_nothing_is_recorded() {
    let world = World::new();
    let catalog = with_dev(&world);
    let refused =
        |answers: &[u32]| match catalog.take_quiz(&world.store, "choosing-a-cache", answers) {
            Err(TakeError::Answers(error)) => error,
            other => panic!("{other:?}"),
        };
    assert_eq!(
        refused(&RIGHT[..9]),
        AnswerError::Count {
            given: 9,
            questions: 10
        }
    );
    let mut far = RIGHT;
    far[5] = 3;
    assert_eq!(
        refused(&far),
        AnswerError::NoChoice {
            number: 6,
            choice: 3,
            choices: 3
        }
    );
    assert_eq!(
        refused(&far).to_string(),
        "question 6 has 3 choices, from 0 to 2; there is no choice 3"
    );
    assert!(matches!(
        catalog.take_quiz(&world.store, "nope", &RIGHT),
        Err(TakeError::Answers(AnswerError::UnknownQuiz(_)))
    ));
    assert!(world.store.quiz_records().unwrap().is_empty());
}

#[test]
fn one_answer_is_checked_without_being_recorded() {
    let world = World::new();
    let catalog = with_dev(&world);
    let checked = catalog.check_answer("choosing-a-cache", 9, 0).unwrap();
    assert!(!checked.right());
    assert_eq!(checked.answer, 2);
    assert_eq!(
        checked.part.as_deref(),
        Some("cache-eviction#least-recently-used")
    );
    assert!(
        catalog
            .check_answer("choosing-a-cache", 9, 2)
            .unwrap()
            .right()
    );
    assert_eq!(
        catalog.check_answer("choosing-a-cache", 11, 0),
        Err(AnswerError::NoQuestion {
            number: 11,
            questions: 10
        })
    );
    assert!(catalog.check_answer("choosing-a-cache", 0, 0).is_err());
    assert!(world.store.quiz_records().unwrap().is_empty());
}

/// A quiz never holds a topic back or moves it on (S6), and never comes back in Review (S8).
#[test]
fn a_quiz_changes_no_topic_and_is_not_reviewed() {
    let world = World::new();
    let catalog = with_dev(&world);
    let before = catalog.path(&world.store, Subject::SystemDesign).unwrap();
    let caching = before.topics.iter().find(|t| t.name == "Caching").unwrap();
    assert_eq!(caching.state, TopicState::NotStarted);

    catalog
        .take_quiz(&world.store, "choosing-a-cache", &RIGHT)
        .unwrap();
    catalog
        .take_quiz(&world.store, "choosing-a-cache", &answers(5))
        .unwrap();

    let after = catalog.path(&world.store, Subject::SystemDesign).unwrap();
    assert_eq!(after, before);
    let subjects = catalog.subjects(&world.store).unwrap();
    assert_eq!(subjects[0].topics_done, 0);
    let queue = reviews::queue(&world.store, &catalog).unwrap();
    assert!(queue.today.is_empty() && queue.coming.is_empty() && queue.mastered.is_empty());
    assert!(reviews::due(&world.store).unwrap().is_empty());

    // Nor does it once the lesson is read and the cards known: the topic is done on those alone,
    // the quiz passed or not.
    for part in &caching.lesson.parts {
        world.store.mark_lesson_read(&part.slug).unwrap();
    }
    let read = catalog.path(&world.store, Subject::SystemDesign).unwrap();
    let topic = read.topics.iter().find(|t| t.name == "Caching").unwrap();
    assert_eq!(
        topic.state,
        TopicState::InProgress,
        "its cards are not known yet"
    );
    let session = cards::start(
        &world.store,
        &catalog,
        Subject::SystemDesign,
        &caching.slug,
        None,
        true,
    )
    .unwrap();
    for card in &session.left {
        cards::answer(&world.store, &catalog, session.id, card, true).unwrap();
    }
    let known = catalog.path(&world.store, Subject::SystemDesign).unwrap();
    let topic = known.topics.iter().find(|t| t.name == "Caching").unwrap();
    assert_eq!(topic.state, TopicState::Done);
}

/// A user pack of System design beside the sample pack, with the quizzes given, by slug.
fn user_pack(world: &World, quizzes: &[(&str, &str)]) -> PathBuf {
    let pack = world.user().join("more-design");
    write(
        pack.join("pack.toml"),
        "format = 1\nname = \"more-design\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
         subject = \"system-design\"\n",
    );
    write(
        pack.join("wiki/queues.md"),
        "+++\ntitle = \"Queues\"\ntopics = [\"Caching\"]\n+++\n\nA queue between two services.\n",
    );
    for (slug, text) in quizzes {
        write(pack.join(format!("quizzes/{slug}.toml")), text);
    }
    pack
}

fn quiz(topic: &str, choices: &str, part: &str) -> String {
    format!(
        "title = \"More\"\ntopic = \"{topic}\"\n\n[[questions]]\nquestion = \"Which?\"\n\
         why = \"Because.\"\nchoices = [{choices}]\n{part}"
    )
}

#[test]
fn a_bad_quiz_is_left_out_with_a_clear_message() {
    let world = World::new();
    let one = "{ text = \"a\", right = true }, { text = \"b\" }";
    let pack = user_pack(
        &world,
        &[
            (
                "no-right",
                &quiz("Caching", "{ text = \"a\" }, { text = \"b\" }", ""),
            ),
            (
                "two-right",
                &quiz(
                    "Caching",
                    "{ text = \"a\", right = true }, { text = \"b\", right = true }",
                    "",
                ),
            ),
            ("unknown-topic", &quiz("Message queues", one, "")),
            // A topic of the other subject is no topic of this one.
            ("other-subject", &quiz("Two Pointers", one, "")),
            ("lost-part", &quiz("Caching", one, "part = \"nowhere#x\"\n")),
            ("good", &quiz("Caching", one, "part = \"queues\"\n")),
            ("choosing-a-cache", &quiz("Caching", one, "")),
        ],
    );
    let catalog = with_dev(&world);
    let found: Vec<(String, &str)> = catalog
        .diagnostics()
        .iter()
        .filter(|d| d.pack_dir == pack)
        .map(|d| (d.path.display().to_string(), d.reason.as_str()))
        .collect();
    assert_eq!(
        found,
        [
            (
                "quizzes/no-right.toml".to_owned(),
                "question 1: has no right choice; mark the one right choice with `right = true`"
            ),
            (
                "quizzes/two-right.toml".to_owned(),
                "question 1: has 2 right choices (1, 2); a question has exactly one"
            ),
            (
                "quizzes/choosing-a-cache.toml".to_owned(),
                "skipped: the pack `system-design` already has a quiz `choosing-a-cache`"
            ),
            (
                "quizzes/lost-part.toml".to_owned(),
                "question 1: left out the link to `nowhere`: no pack has that wiki page"
            ),
            (
                "quizzes/other-subject.toml".to_owned(),
                "skipped: topic `Two Pointers` is on no learning path of System design; name a \
                 topic of a roadmap of the subject"
            ),
            (
                "quizzes/unknown-topic.toml".to_owned(),
                "skipped: topic `Message queues` is on no learning path of System design; name \
                 a topic of a roadmap of the subject"
            ),
        ]
    );
    let slugs: Vec<&str> = catalog
        .pack_quizzes()
        .iter()
        .map(|q| q.slug.as_str())
        .collect();
    assert_eq!(slugs, ["choosing-a-cache", "good", "lost-part"]);
    assert_eq!(catalog.quiz("lost-part").unwrap().questions[0].part, None);
    assert_eq!(
        catalog.quiz("good").unwrap().questions[0].part.as_deref(),
        Some("queues")
    );
    assert_eq!(
        catalog.quiz("choosing-a-cache").unwrap().pack,
        "system-design"
    );
}
