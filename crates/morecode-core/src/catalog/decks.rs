//! The decks of flashcards: each topic's cards, gathered from the packs of its subject.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{self, Subject};

use super::Catalog;

/// A card of a deck, from the pack that has it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeckCard {
    /// Its id, unique across the loaded packs: the user's answers are kept by it.
    pub id: String,
    /// The pack it comes from.
    pub pack: String,
    /// Markdown.
    pub question: String,
    /// Markdown.
    pub answer: String,
    /// The slug of the lesson part (a wiki page) it comes from.
    pub part: Option<String>,
}

/// A topic's deck: the cards of every pack of its subject for that topic.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Deck {
    pub subject: Subject,
    /// The topic as a slug: what addresses the deck.
    pub slug: String,
    /// The topic as the first pack with a deck of it names it.
    pub topic: String,
    /// Its cards, pack by pack in load order, each pack's in the order of its file.
    pub cards: Vec<DeckCard>,
}

/// A pack's decks the catalog gathers.
pub(super) struct Source<'a> {
    pub pack: &'a str,
    pub subject: Subject,
    pub decks: &'a [pack::Deck],
}

/// The decks of `sources`, in the order they first appear. A card id is unique across packs, as a
/// slug is: one an earlier pack took is reported and left out.
pub(super) fn gather<'a>(
    sources: impl IntoIterator<Item = Source<'a>>,
    report: &mut impl FnMut(&'a str, PathBuf, String),
) -> Vec<Deck> {
    let mut decks: Vec<Deck> = Vec::new();
    let mut taken: BTreeMap<&str, &str> = BTreeMap::new();
    for source in sources {
        for found in source.decks {
            let at = match decks
                .iter()
                .position(|deck| deck.subject == source.subject && deck.slug == found.slug)
            {
                Some(at) => at,
                None => {
                    decks.push(Deck {
                        subject: source.subject,
                        slug: found.slug.clone(),
                        topic: found.topic.clone(),
                        cards: Vec::new(),
                    });
                    decks.len() - 1
                }
            };
            for card in &found.cards {
                if let Some(owner) = taken.get(card.id.as_str()) {
                    report(
                        source.pack,
                        Path::new(pack::CARDS_DIR).join(format!("{}.toml", found.slug)),
                        format!(
                            "skipped the card `{}`: the pack `{owner}` already has a card of that id",
                            card.id
                        ),
                    );
                    continue;
                }
                taken.insert(&card.id, source.pack);
                decks[at].cards.push(DeckCard {
                    id: card.id.clone(),
                    pack: source.pack.to_owned(),
                    question: card.question.clone(),
                    answer: card.answer.clone(),
                    part: card.part.clone(),
                });
            }
        }
    }
    decks.retain(|deck| !deck.cards.is_empty());
    decks
}

impl Catalog {
    /// Every deck, in the order the packs loaded.
    pub fn decks(&self) -> &[Deck] {
        &self.decks
    }

    /// The deck of the topic `slug` of `subject`, if a pack has one.
    pub fn deck(&self, subject: Subject, slug: &str) -> Option<&Deck> {
        self.decks
            .iter()
            .find(|deck| deck.subject == subject && deck.slug == slug)
    }

    /// Where the topic `name` of `subject` comes on its learning path, and its group there:
    /// `None` when the path does not have it.
    pub fn topic_on_path(&self, subject: Subject, name: &str) -> Option<(usize, Option<&str>)> {
        let listed = self.listed_path(subject)?;
        let at = listed.path().topics.iter().position(|t| t.name == name)?;
        Some((at, listed.path().topics[at].group.as_deref()))
    }

    /// The title of the wiki page `slug`, if a pack has it.
    pub fn page_title(&self, slug: &str) -> Option<&str> {
        self.wiki.page(slug).map(|page| page.summary.title.as_str())
    }

    /// The slugs of the lesson of the topic `name` of `subject`, in the lesson's order: its
    /// overview, then its other pages by their `order`, as [`Catalog::path`] gives its parts.
    pub fn lesson_pages<'a>(
        &'a self,
        subject: Subject,
        name: &'a str,
    ) -> impl Iterator<Item = &'a str> {
        self.wiki
            .of_topic(subject, name)
            .map(|page| page.summary.slug.as_str())
    }
}
