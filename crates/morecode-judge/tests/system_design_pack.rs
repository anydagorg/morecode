//! The shipped System design pack (`packs/system-design-core/`): Foundations, its lesson parts, deck
//! and quizzes, as `docs/architecture/content.md` describes them.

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
fn foundations_has_eleven_parts_a_deck_of_fifty_cards_and_ten_quizzes() {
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
    assert_eq!(topics, ["Foundations"]);

    let parts: Vec<&pack::WikiPage> = pack
        .wiki
        .iter()
        .filter(|page| {
            page.topics
                .first()
                .is_some_and(|topic| topic == "Foundations")
        })
        .collect();
    assert_eq!(parts.len(), 11);
    let overviews: Vec<_> = parts
        .iter()
        .filter(|page| page.overview.is_some())
        .collect();
    assert_eq!(overviews.len(), 1);
    assert_eq!(overviews[0].slug, "foundations");
    assert!(overviews[0].order.is_none());
    let mut orders: Vec<u32> = parts.iter().filter_map(|page| page.order).collect();
    orders.sort();
    assert_eq!(orders, (1..=10).collect::<Vec<_>>());

    let [deck] = &pack.decks[..] else {
        panic!("one deck, not {}", pack.decks.len());
    };
    assert_eq!(
        (deck.slug.as_str(), deck.topic.as_str()),
        ("foundations", "Foundations")
    );
    assert_eq!(deck.cards.len(), 50);
    for card in &deck.cards {
        let part = card.part.as_deref().expect("every card names its part");
        assert!(
            parts.iter().any(|page| page.slug == part),
            "`{}` is no part of Foundations",
            card.id
        );
    }
    for page in &parts {
        let cards = deck
            .cards
            .iter()
            .filter(|card| card.part.as_deref() == Some(page.slug.as_str()))
            .count();
        let want = if page.overview.is_some() { 0 } else { 5 };
        assert_eq!(cards, want, "{}: {cards} cards", page.slug);
    }

    assert_eq!(pack.quizzes.len(), 10);
    for file in &pack.quizzes {
        assert_eq!(file.quiz.topic, "Foundations");
        assert_eq!(file.quiz.questions.len(), 5, "{}", file.slug);
        for question in &file.quiz.questions {
            assert!((2..=6).contains(&question.choices.len()));
            assert_eq!(question.choices.iter().filter(|c| c.right).count(), 1);
            let part = question
                .part_page()
                .expect("every question links to its part");
            assert!(
                parts.iter().any(|page| page.slug == part),
                "{}: `{part}` is no part of Foundations",
                file.slug
            );
        }
    }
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
