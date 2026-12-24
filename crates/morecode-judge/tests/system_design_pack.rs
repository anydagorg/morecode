//! The shipped System design pack (`packs/system-design-core/`): Foundations and the case studies,
//! their lesson parts, decks and quizzes, as `docs/architecture/content.md` describes them.

use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Subject};

fn dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs/system-design-core")
}

#[test]
fn the_pack_is_valid_and_teaches_system_design_from_lessons() {
    assert_eq!(pack::validate(&dir()), []);
    let pack = pack::load(&dir()).expect("the System design pack loads");
    assert_eq!(pack.manifest.name, "system-design-core");
    assert_eq!(pack.manifest.subject, Subject::SystemDesign);
    assert!(pack.problems.is_empty());
}

#[test]
fn the_path_is_foundations_then_the_case_studies() {
    let pack = pack::load(&dir()).expect("the System design pack loads");
    let [path] = &pack.roadmaps[..] else {
        panic!("one learning path, not {}", pack.roadmaps.len());
    };
    let topics: Vec<&str> = path
        .roadmap
        .topics
        .iter()
        .map(|t| t.name.as_str())
        .collect();
    assert_eq!(topics, ["Foundations", "Case studies"]);
}

#[test]
fn foundations_has_ten_parts_after_its_overview() {
    let pack = pack::load(&dir()).expect("the System design pack loads");
    assert_eq!(a_topic(&pack, "Foundations", "foundations"), 10);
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
    let pack = pack::load(&dir()).expect("the System design pack loads");
    assert!(a_topic(&pack, "Case studies", "case-studies") >= 1);
    let overview = pack
        .wiki
        .iter()
        .find(|page| page.slug == "case-studies")
        .expect("the overview");
    let designs = pack
        .wiki
        .iter()
        .filter(|page| page.topics == ["Case studies"] && page.overview.is_none());
    for page in designs {
        let steps: Vec<&str> = page
            .body
            .lines()
            .filter_map(|line| line.strip_prefix("## "))
            .collect();
        assert_eq!(steps, STEPS, "{}.md", page.slug);
        assert!(
            overview.body.contains(&format!("](wiki:{})", page.slug)),
            "case-studies.md does not list {}",
            page.slug
        );
    }
}

/// A topic is an overview and parts in order, with five cards and a quiz of five questions for each
/// part. Returns how many parts there are after the overview.
fn a_topic(pack: &pack::Pack, topic: &str, overview: &str) -> usize {
    let (overviews, mut parts): (Vec<&pack::WikiPage>, Vec<&pack::WikiPage>) = pack
        .wiki
        .iter()
        .filter(|page| page.topics.first().is_some_and(|name| name == topic))
        .partition(|page| page.overview.is_some());
    let [first] = overviews[..] else {
        panic!("one overview of {topic}, not {}", overviews.len());
    };
    assert_eq!((first.slug.as_str(), first.order), (overview, None));
    parts.sort_by_key(|page| page.order);
    // Each part has a place of its own. Places may be missing while the parts before are written.
    for page in &parts {
        assert!(page.order.is_some(), "{}.md has no order", page.slug);
    }
    for pair in parts.windows(2) {
        assert_ne!(
            pair[0].order, pair[1].order,
            "{} and {} have the same order",
            pair[0].slug, pair[1].slug
        );
    }

    let decks: Vec<_> = pack.decks.iter().filter(|d| d.topic == topic).collect();
    let [deck] = decks[..] else {
        panic!("one deck of {topic}, not {}", decks.len());
    };
    assert_eq!(deck.slug, overview);
    let quizzes: Vec<_> = pack
        .quizzes
        .iter()
        .filter(|file| file.quiz.topic == topic)
        .collect();
    assert_eq!(quizzes.len(), parts.len());
    // Each card and each question names a part, and these are all of them.
    assert_eq!(deck.cards.len(), 5 * parts.len());
    for page in &parts {
        let cards = deck
            .cards
            .iter()
            .filter(|card| card.part.as_deref() == Some(page.slug.as_str()))
            .count();
        assert_eq!(cards, 5, "{}: {cards} cards", page.slug);
    }
    for file in quizzes {
        assert_eq!(file.quiz.questions.len(), 5, "{}", file.slug);
        for question in &file.quiz.questions {
            assert!((2..=6).contains(&question.choices.len()));
            assert_eq!(question.choices.iter().filter(|c| c.right).count(), 1);
            let part = question
                .part_page()
                .expect("every question links to its part");
            assert!(
                parts.iter().any(|page| page.slug == part),
                "{}: `{part}` is no part of {topic}",
                file.slug
            );
        }
    }
    parts.len()
}

/// About three lines of the lesson's column on a laptop, 760 px wide.
const PARAGRAPH: usize = 280;

/// A lesson in pictures (`docs/architecture/content.md`, "Writing a System design lesson"): what a
/// reader sees before they unfold anything is short, and a picture comes first. The pages without a
/// picture are not written so yet.
#[test]
fn a_lesson_in_pictures_opens_with_one_and_keeps_its_paragraphs_short() {
    let pack = pack::load(&dir()).expect("the System design pack loads");
    let mut drawn = 0;
    for page in &pack.wiki {
        let visuals = pack::visual_references(&page.body);
        if visuals.is_empty() {
            continue;
        }
        drawn += 1;
        let blocks: Vec<&str> = page.body.split("\n\n").map(str::trim).collect();
        assert!(
            blocks[0].starts_with("!["),
            "{}.md does not open with a picture",
            page.slug
        );
        for block in blocks {
            let text = !block.starts_with(['#', '>', '!', '-', '|', '`']);
            assert!(
                !text || block.chars().count() <= PARAGRAPH,
                "{}.md: a paragraph is over {PARAGRAPH} characters: {block}",
                page.slug
            );
        }
    }
    assert!(drawn >= 1);
}
