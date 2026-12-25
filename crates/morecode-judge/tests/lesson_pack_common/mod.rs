//! What every shipped pack of lessons holds to, whatever its subject: a topic's overview, parts,
//! deck and quizzes, and the form of a lesson in pictures. `docs/architecture/content.md`
//! describes both.
#![allow(dead_code)]

use std::path::Path;

use morecode_judge::pack::{self, Pack, Subject, WikiPage, topic_slug};

/// The pack of this name in `packs/`: valid, of its subject, and made of lessons only.
pub fn load(name: &str, subject: Subject) -> Pack {
    let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packs")
        .join(name);
    assert_eq!(pack::validate(&dir), []);
    let pack = pack::load(&dir).unwrap_or_else(|found| panic!("{name}: {found:#?}"));
    assert_eq!(pack.manifest.name, name);
    assert_eq!(pack.manifest.subject, subject);
    assert!(pack.problems.is_empty());
    pack
}

/// The topics of the pack's one learning path, in order.
pub fn topics(pack: &Pack) -> Vec<&str> {
    let [path] = &pack.roadmaps[..] else {
        panic!("one learning path, not {}", pack.roadmaps.len());
    };
    path.roadmap
        .topics
        .iter()
        .map(|t| t.name.as_str())
        .collect()
}

/// The texts of a page's `##` headings.
pub fn sections(page: &WikiPage) -> Vec<&str> {
    page.body
        .lines()
        .filter_map(|line| line.strip_prefix("## "))
        .collect()
}

/// A topic is an overview that lists its parts, and those parts in order, with five cards and a quiz
/// of five questions for each. Returns the parts, without the overview.
pub fn a_topic<'a>(pack: &'a Pack, topic: &str, overview: &str) -> Vec<&'a WikiPage> {
    let (overviews, mut parts): (Vec<&WikiPage>, Vec<&WikiPage>) = pack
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
    // The overview has a line for each part, in the order of the parts.
    let listed: Vec<&str> = first
        .body
        .lines()
        .filter_map(|line| line.strip_prefix("- [")?.split_once("](wiki:"))
        .filter_map(|(_, rest)| Some(rest.split_once(')')?.0))
        .collect();
    let slugs: Vec<&str> = parts.iter().map(|page| page.slug.as_str()).collect();
    assert_eq!(listed, slugs, "the lines of {overview}.md");

    let decks: Vec<_> = pack.decks.iter().filter(|d| d.topic == topic).collect();
    let [deck] = decks[..] else {
        panic!("one deck of {topic}, not {}", decks.len());
    };
    assert_eq!(deck.slug, topic_slug(topic));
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
    parts
}

/// About three lines of the lesson's column on a laptop, 760 px wide.
const PARAGRAPH: usize = 280;

/// A lesson in pictures ("Writing a System design lesson"): what a reader sees before they unfold
/// anything is short, and a picture comes first.
pub fn is_in_pictures(page: &WikiPage) {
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
