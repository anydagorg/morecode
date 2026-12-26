//! The development packs (`testdata/dev-packs/`), which only a debug build and the tests load, are
//! valid, and no package ships them (`docs/architecture/content.md`, "The sample pack"). Every
//! package ships `packs/` and nothing else of the checkout's packs, so none of them may be there.

use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Subject};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn dirs(under: &str) -> Vec<PathBuf> {
    let parent = root().join(under);
    let mut dirs: Vec<PathBuf> = fs::read_dir(&parent)
        .unwrap_or_else(|error| panic!("{}: {error}", parent.display()))
        .map(|entry| entry.expect("an entry").path())
        .filter(|path| path.is_dir())
        .collect();
    dirs.sort();
    dirs
}

#[test]
fn every_development_pack_is_valid() {
    let packs = dirs("testdata/dev-packs");
    assert!(!packs.is_empty());
    for dir in packs {
        assert_eq!(pack::validate(&dir), [], "{}", dir.display());
    }
}

#[test]
fn the_sample_pack_teaches_system_design_in_a_few_topics() {
    let dir = root().join("testdata/dev-packs/system-design");
    let pack = pack::load(&dir).expect("the sample pack loads");
    assert_eq!(pack.manifest.subject, Subject::SystemDesign);
    assert!(pack.problems.is_empty());
    let [path] = &pack.roadmaps[..] else {
        panic!("one path, not {}", pack.roadmaps.len());
    };
    let topics = &path.roadmap.topics;
    assert!((3..=4).contains(&topics.len()), "{} topics", topics.len());
    for topic in topics {
        let parts = pack
            .wiki
            .iter()
            .filter(|page| page.topics.first() == Some(&topic.name))
            .count();
        assert!((2..=4).contains(&parts), "{}: {parts} parts", topic.name);
        // A deck per topic, named after it.
        let deck = pack
            .decks
            .iter()
            .find(|deck| deck.topic == topic.name)
            .unwrap_or_else(|| panic!("{} has no deck", topic.name));
        assert_eq!(deck.slug, pack::topic_slug(&topic.name));
        assert!((3..=6).contains(&deck.cards.len()), "{}", topic.name);
    }
    assert_eq!(pack.decks.len(), topics.len());
}

/// One quiz of ten questions, so that the pass line (8 of 10) can be tested, on a topic of the
/// pack's path and linking only to its own pages.
#[test]
fn the_sample_pack_has_a_quiz_of_ten_questions() {
    let dir = root().join("testdata/dev-packs/system-design");
    let pack = pack::load(&dir).expect("the sample pack loads");
    let [quiz] = &pack.quizzes[..] else {
        panic!("one quiz, not {}", pack.quizzes.len());
    };
    assert_eq!(quiz.quiz.questions.len(), 10);
    let topics = &pack.roadmaps[0].roadmap.topics;
    assert!(topics.iter().any(|topic| topic.name == quiz.quiz.topic));
    for question in &quiz.quiz.questions {
        let page = question
            .part_page()
            .expect("every question links to a part");
        assert!(
            pack.wiki.iter().any(|p| p.slug == page),
            "{page} is no page of the pack"
        );
    }
}

/// The packs of the same topics: three subjects whose paths name their topics alike, each with a deck
/// per topic and a quiz, for the tests that keep the subjects apart.
#[test]
fn the_packs_of_the_same_topics_are_valid_and_name_their_topics_alike() {
    let packs: Vec<_> = dirs("testdata/same-topics")
        .into_iter()
        .map(|dir| {
            assert_eq!(pack::validate(&dir), [], "{}", dir.display());
            pack::load(&dir).expect("a pack of the same topics loads")
        })
        .collect();
    let subjects: Vec<_> = packs.iter().map(|pack| pack.manifest.subject).collect();
    assert_eq!(
        subjects,
        [
            Subject::DataEngineering,
            Subject::MachineLearning,
            Subject::SystemDesign
        ]
    );
    for pack in &packs {
        let topics: Vec<&str> = pack.roadmaps[0]
            .roadmap
            .topics
            .iter()
            .map(|topic| topic.name.as_str())
            .collect();
        assert_eq!(topics, ["Foundations", "Case studies"]);
        let mut decks: Vec<&str> = pack.decks.iter().map(|d| d.topic.as_str()).collect();
        decks.sort_unstable();
        assert_eq!(decks, ["Case studies", "Foundations"]);
        assert_eq!(pack.quizzes[0].quiz.topic, "Foundations");
    }
}

#[test]
fn no_package_ships_a_development_pack() {
    let shipped: Vec<_> = dirs("packs")
        .into_iter()
        .map(|dir| {
            pack::load_index(&dir)
                .expect("a bundled pack loads")
                .0
                .manifest
        })
        .collect();
    let same_topics = dirs("testdata/same-topics");
    for dir in dirs("testdata/dev-packs").into_iter().chain(same_topics) {
        let dev = pack::load(&dir).expect("a development pack loads").manifest;
        for bundled in &shipped {
            assert_ne!(bundled.name, dev.name, "packs/ has the development pack");
        }
    }
    // What the packages and the image are made of: `packs/`, never `testdata/`.
    for file in [
        "desktop/electron-builder.yml",
        "Dockerfile",
        ".dockerignore",
    ] {
        let text = fs::read_to_string(root().join(file)).expect(file);
        assert!(!text.contains("testdata"), "{file} names testdata/");
    }
}

#[test]
fn every_bundled_pack_names_its_subject() {
    for dir in dirs("packs") {
        let text = fs::read_to_string(dir.join(pack::PACK_FILE)).unwrap();
        let table: toml::Table = text.parse().unwrap();
        assert!(
            table.contains_key("subject"),
            "{}: pack.toml names no subject",
            dir.display()
        );
    }
}
