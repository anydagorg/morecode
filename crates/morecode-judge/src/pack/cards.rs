//! `cards/<topic>.toml`: a topic's deck of flashcards, each a question and its answer.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io;
use std::path::Path;

use serde::{Deserialize, Serialize};

use super::CARDS_DIR;
use super::load::{Diagnostic, toml_reason};
use super::manifest::is_slug;
use super::wiki::WikiPage;

/// The contents of one `cards/<topic>.toml`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct DeckFile {
    /// The cards, in the order a session shows them.
    pub cards: Vec<Card>,
}

/// One flashcard.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Card {
    /// A slug, unique among the cards of every deck of the pack (`cache-aside`). The user's
    /// answers are kept by it.
    pub id: String,
    /// Markdown.
    pub question: String,
    /// Markdown.
    pub answer: String,
    /// The lesson part it comes from: the slug of a wiki page of the pack about the deck's topic.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<String>,
}

/// A valid deck of a pack.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Deck {
    /// The file's name without `.toml`: the topic as a slug ([`topic_slug`]).
    pub slug: String,
    /// The topic, as the pack names it (`Caching`).
    pub topic: String,
    /// The cards, in the file's order.
    pub cards: Vec<Card>,
}

impl DeckFile {
    /// Parses a deck file's text. Unknown keys are an error.
    pub fn parse(text: &str) -> Result<DeckFile, toml::de::Error> {
        toml::from_str(text)
    }
}

/// `Heap / Priority Queue` as `heap-priority-queue`, `Math & Geometry` as `math-and-geometry`:
/// what a deck's file is named after, and the address of a topic's lesson.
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

/// Reads the optional `cards/` directory of the pack in `root`: every valid deck, by file name,
/// reporting the others in `diagnostics`. `topics` is every topic the pack names (in its
/// roadmaps, its pages and its problems), and `pages` its valid wiki pages: a deck is of one of
/// those topics, and a card's `part` one of those pages about it. A deck with anything wrong is
/// left out whole.
pub(super) fn load_decks(
    root: &Path,
    topics: &BTreeSet<String>,
    pages: &[WikiPage],
    diagnostics: &mut Vec<Diagnostic>,
) -> Vec<Deck> {
    let dir = Path::new(CARDS_DIR);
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
    // A topic by its slug: the first name that makes it.
    let mut by_slug: BTreeMap<String, &str> = BTreeMap::new();
    for topic in topics {
        by_slug.entry(topic_slug(topic)).or_insert(topic);
    }
    // Which deck took each id, across the pack's decks.
    let mut taken: BTreeMap<String, String> = BTreeMap::new();
    let mut decks = Vec::new();
    for name in names {
        let path = dir.join(&name);
        let slug = name.to_str().and_then(|n| n.strip_suffix(".toml"));
        // Only a regular file is read: reading a pipe would block.
        let Some(slug) = slug.filter(|slug| is_slug(slug) && root.join(&path).is_file()) else {
            report(
                &path,
                "cards/ holds one file per topic, `<topic>.toml` with the topic as a slug \
                 (`caching` for Caching)"
                    .to_owned(),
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
        let file = match DeckFile::parse(&text) {
            Ok(file) => file,
            Err(error) => {
                report(&path, toml_reason(&text, &error, 0));
                continue;
            }
        };
        let Some(topic) = by_slug.get(slug).copied() else {
            let known: Vec<&str> = by_slug.keys().map(String::as_str).collect();
            report(
                &path,
                if known.is_empty() {
                    format!(
                        "`{slug}` is not a topic of the pack, which names none: a deck is \
                         `cards/<topic>.toml` for a topic of its roadmaps, pages or problems"
                    )
                } else {
                    format!(
                        "`{slug}` is not a topic of the pack: a deck is `cards/<topic>.toml`, \
                         the topic as a slug, one of {}",
                        known
                            .iter()
                            .map(|known| format!("`{known}`"))
                            .collect::<Vec<_>>()
                            .join(", ")
                    )
                },
            );
            continue;
        };
        let errors = deck_errors(&file, topic, pages, &taken);
        if !errors.is_empty() {
            for reason in errors {
                report(&path, reason);
            }
            continue;
        }
        for card in &file.cards {
            taken.insert(card.id.clone(), slug.to_owned());
        }
        decks.push(Deck {
            slug: slug.to_owned(),
            topic: topic.to_owned(),
            cards: file.cards,
        });
    }
    decks
}

/// Every rule the deck `file` of `topic` breaks, as reasons. `taken` has the ids of the pack's
/// decks read before it, each with its deck's slug.
fn deck_errors(
    file: &DeckFile,
    topic: &str,
    pages: &[WikiPage],
    taken: &BTreeMap<String, String>,
) -> Vec<String> {
    let mut errors = Vec::new();
    if file.cards.is_empty() {
        errors.push("has no cards".to_owned());
    }
    for (at, card) in file.cards.iter().enumerate() {
        let id = &card.id;
        let number = at + 1;
        if !is_slug(id) {
            errors.push(format!(
                "card {number}: `{id}` is not a slug: lowercase letters and digits in groups \
                 joined by single hyphens"
            ));
        } else if file.cards[..at].iter().any(|other| &other.id == id) {
            errors.push(format!("card {number}: the id `{id}` is in the deck twice"));
        } else if let Some(deck) = taken.get(id) {
            errors.push(format!(
                "card {number}: the id `{id}` is a card of `cards/{deck}.toml` already: an id is \
                 unique in the pack"
            ));
        }
        if card.question.trim().is_empty() {
            errors.push(format!("card `{id}`: the question is empty"));
        }
        if card.answer.trim().is_empty() {
            errors.push(format!("card `{id}`: the answer is empty"));
        }
        if let Some(part) = &card.part {
            match pages.iter().find(|page| &page.slug == part) {
                None => errors.push(format!(
                    "card `{id}`: `part` is `{part}`, which is no wiki page of the pack"
                )),
                Some(page) if !page.topics.iter().any(|t| t == topic) => {
                    errors.push(format!(
                        "card `{id}`: `part` is `{part}`, a page that is not about {topic}: a \
                         part is a page of the deck's topic"
                    ));
                }
                Some(_) => {}
            }
        }
    }
    errors
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_deck_file_reads_its_cards_and_refuses_unknown_keys() {
        let file = DeckFile::parse(
            "[[cards]]\nid = \"a\"\nquestion = \"Q?\"\nanswer = \"A.\"\npart = \"p\"\n\n\
             [[cards]]\nid = \"b\"\nquestion = \"Q2?\"\nanswer = \"A2.\"\n",
        )
        .unwrap();
        assert_eq!(file.cards.len(), 2);
        assert_eq!(file.cards[0].part.as_deref(), Some("p"));
        assert_eq!(file.cards[1].part, None);
        let wrong = DeckFile::parse(
            "[[cards]]\nid = \"a\"\nquestion = \"Q\"\nanswer = \"A\"\nhint = \"h\"\n",
        );
        assert!(wrong.is_err());
    }

    #[test]
    fn a_deck_breaks_its_rules_one_by_one() {
        let card = |id: &str, part: Option<&str>| Card {
            id: id.into(),
            question: "Q?".into(),
            answer: "A.".into(),
            part: part.map(Into::into),
        };
        let page = WikiPage {
            slug: "caching".into(),
            title: "Caching".into(),
            topics: vec!["Caching".into()],
            overview: None,
            order: None,
            problems: Vec::new(),
            body: "Text.".into(),
        };
        let other = WikiPage {
            slug: "sharding".into(),
            topics: vec!["Sharding".into()],
            ..page.clone()
        };
        let pages = [page, other];
        let mut taken = BTreeMap::new();
        taken.insert("x".to_owned(), "other".to_owned());
        let file = DeckFile {
            cards: vec![
                card("a", Some("caching")),
                card("a", None),
                card("Not A Slug", None),
                card("x", None),
                card("b", Some("missing")),
                card("c", Some("sharding")),
                Card {
                    question: " ".into(),
                    answer: String::new(),
                    ..card("d", None)
                },
            ],
        };
        let errors = deck_errors(&file, "Caching", &pages, &taken);
        assert_eq!(
            errors,
            [
                "card 2: the id `a` is in the deck twice",
                "card 3: `Not A Slug` is not a slug: lowercase letters and digits in groups \
                 joined by single hyphens",
                "card 4: the id `x` is a card of `cards/other.toml` already: an id is unique in \
                 the pack",
                "card `b`: `part` is `missing`, which is no wiki page of the pack",
                "card `c`: `part` is `sharding`, a page that is not about Caching: a part is a \
                 page of the deck's topic",
                "card `d`: the question is empty",
                "card `d`: the answer is empty",
            ]
        );
        let empty = DeckFile { cards: Vec::new() };
        assert_eq!(
            deck_errors(&empty, "Caching", &pages, &taken),
            ["has no cards"]
        );
    }

    #[test]
    fn a_name_becomes_a_slug() {
        assert_eq!(topic_slug("Heap / Priority Queue"), "heap-priority-queue");
        assert_eq!(topic_slug("Math & Geometry"), "math-and-geometry");
        assert_eq!(topic_slug("Partitioning data"), "partitioning-data");
        assert_eq!(topic_slug(" ?! "), "topic");
    }
}
