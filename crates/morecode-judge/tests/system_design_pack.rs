//! The shipped System design pack (`packs/system-design-core/`): Foundations and the case studies,
//! their lesson parts, decks and quizzes, as `docs/architecture/content.md` describes them.

mod lesson_pack_common;

use lesson_pack_common::{a_topic, is_in_pictures, load, sections, topics};
use morecode_judge::pack::{self, Pack, Subject};

/// Loading it checks that it is valid and teaches System design from lessons.
fn pack() -> Pack {
    load("system-design-core", Subject::SystemDesign)
}

#[test]
fn the_path_is_foundations_then_the_case_studies() {
    assert_eq!(topics(&pack()), ["Foundations", "Case studies"]);
}

#[test]
fn foundations_has_ten_parts_after_its_overview() {
    assert_eq!(a_topic(&pack(), "Foundations", "foundations").len(), 10);
}

/// What every case study goes through, in the order of an interview.
const STEPS: [&str; 6] = [
    "Functional requirements",
    "Non-functional requirements",
    "Core entities",
    "API design",
    "High-level design",
    "Deep dives",
];

#[test]
fn every_case_study_has_the_six_steps_of_an_interview() {
    let pack = pack();
    let designs = a_topic(&pack, "Case studies", "case-studies");
    assert!(!designs.is_empty());
    for page in designs {
        assert_eq!(sections(page), STEPS, "{}.md", page.slug);
    }
}

/// The pages without a picture are not written as lessons in pictures yet.
#[test]
fn a_lesson_in_pictures_opens_with_one_and_keeps_its_paragraphs_short() {
    let pack = pack();
    let drawn: Vec<_> = pack
        .wiki
        .iter()
        .filter(|page| !pack::visual_references(&page.body).is_empty())
        .collect();
    assert!(!drawn.is_empty());
    for page in drawn {
        is_in_pictures(page);
    }
}
