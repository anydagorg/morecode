//! Flashcards: each topic's deck, where each card stands, and sessions of them (S6, S7). The rule
//! is in [`rule`], the decks in [`crate::catalog`] and the answers in [`crate::store`]; here they
//! meet. See `docs/architecture/core.md`, "Flashcards".

pub mod rule;

use std::collections::HashMap;

use crate::catalog::{Catalog, CatalogError, Deck, DeckCard, Subject};
use crate::store::{CardAnswer, CardSessionRow, Date, Store, StoreError};

pub use rule::{CardReview, Standing};

/// Why a request about cards is refused.
#[derive(Debug, thiserror::Error)]
pub enum CardError {
    #[error("there is no deck of `{topic}` in {}", .subject.name())]
    UnknownDeck { subject: Subject, topic: String },
    /// A session of the due cards was asked for, and none is.
    #[error("no card of `{0}` is due: study every card instead")]
    NothingDue(String),
    /// A session of every due card of a subject was asked for, and none is.
    #[error("no card of {} is due", .0.name())]
    NothingDueIn(Subject),
    /// A session of one part of a deck was asked for, and no card of the deck comes from it.
    #[error("no card of `{topic}` comes from the part `{part}`: its parts are {parts}")]
    UnknownPart {
        topic: String,
        part: String,
        /// The parts its cards come from, as a list to read.
        parts: String,
    },
    /// A session of the due cards of one part of a deck was asked for, and none is.
    #[error("no card of the part `{part}` of `{topic}` is due: study every card of it instead")]
    NothingDueInPart { topic: String, part: String },
    #[error("there is no card session {0}")]
    UnknownSession(i64),
    #[error("card session {0} is over: every card's last answer is right")]
    SessionOver(i64),
    /// The card is not one the session has left to answer.
    #[error("`{card}` is not a card left in session {session}: answer one of {left}")]
    NotLeft {
        session: i64,
        card: String,
        /// The cards it has left, as a list to read.
        left: String,
    },
    #[error(transparent)]
    Catalog(#[from] CatalogError),
}

impl From<StoreError> for CardError {
    fn from(error: StoreError) -> Self {
        Self::Catalog(error.into())
    }
}

type Result<T, E = CardError> = std::result::Result<T, E>;

/// The lesson part a card comes from.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PartRef {
    /// The wiki page's slug.
    pub slug: String,
    /// Its title; `None` when no pack has the page any more.
    pub title: Option<String>,
}

/// A card, and where it stands.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CardState {
    pub id: String,
    pub pack: String,
    /// Its deck's topic, as a slug.
    pub topic: String,
    /// Its deck's topic, as the pack names it.
    pub topic_name: String,
    pub question: String,
    pub answer: String,
    pub part: Option<PartRef>,
    pub review: CardReview,
}

/// A lesson part of a deck, and how far the user is in its cards: the cards of the deck that come
/// from that part (P5).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PartSummary {
    /// The wiki page's slug, which addresses the part.
    pub slug: String,
    /// Its title; `None` when no pack has the page any more.
    pub title: Option<String>,
    /// How many of the deck's cards come from it.
    pub cards: usize,
    /// How many of them are known: their last answer was right.
    pub known: usize,
    /// How many of them are due.
    pub due: usize,
    /// How many of them were never answered.
    pub new: usize,
    /// How many of them are mastered.
    pub mastered: usize,
}

/// A deck and how far the user is in it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeckSummary {
    pub subject: Subject,
    /// The topic as a slug, which addresses the deck.
    pub slug: String,
    /// The topic as the pack names it.
    pub topic: String,
    /// Its group on the subject's learning path; `None` off the path, or on one without groups.
    pub group: Option<String>,
    /// How many cards it has.
    pub cards: usize,
    /// How many are known: their last answer was right.
    pub known: usize,
    /// How many are due: their day has come, or their last answer was wrong.
    pub due: usize,
    /// How many were never answered.
    pub new: usize,
    /// How many are mastered: answered right on day 30.
    pub mastered: usize,
    /// When one of its cards was last answered, in milliseconds since the Unix epoch.
    pub answered_at: Option<i64>,
    /// The earliest day of its due cards: how overdue the deck is, which orders it in the review
    /// queue among the problems (S11). `None` when none is due.
    pub due_day: Option<Date>,
    /// How many days from today `due_day` is: 0 or less.
    pub due_days: Option<i64>,
    /// The lesson parts its cards come from, each once, in the lesson's order (a part that is not
    /// in the lesson comes after, in the order of its first card). A card with no part is counted
    /// in the deck only.
    pub parts: Vec<PartSummary>,
}

/// A deck with its cards.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DeckDetail {
    pub summary: DeckSummary,
    /// In the deck's order.
    pub cards: Vec<CardState>,
}

/// A session and what is left of it: of one deck, or of the due cards of every deck of a subject
/// (S9, "Study the N due").
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Session {
    pub id: i64,
    pub subject: Subject,
    /// The deck it is of, as it is now; `None` for a session of the whole subject.
    pub deck: Option<DeckSummary>,
    /// The part of the deck it is of, as it is now; `None` for a session of a whole deck or
    /// subject.
    pub part: Option<PartSummary>,
    /// How many cards of what it is of (its part, its deck, or its subject) are due now.
    pub due: usize,
    /// It has every card of its deck (or part), not only the due ones. Never for a whole subject.
    pub every_card: bool,
    /// When it was started, in milliseconds since the Unix epoch.
    pub started_at: i64,
    /// Its cards in the order it started with, as they stand now. A card that left every pack
    /// since is left out.
    pub cards: Vec<CardState>,
    /// The ids of the cards it has left, in the order to show them ([`rule::pending`]): the first
    /// is the next.
    pub left: Vec<String>,
    /// How many of its cards were answered right in it (each one's last answer).
    pub right: usize,
    /// How many wrong answers were given in it.
    pub wrong: usize,
    /// Every card's last answer in it is right.
    pub over: bool,
}

/// What answering a card gives: the card as it stands now, and its session.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Answered {
    pub card: CardState,
    pub session: Session,
}

/// Today, only if something was ever answered: a card with no answer stands the same any day.
fn today(store: &Store, answers: &HashMap<String, Vec<CardAnswer>>) -> Result<Date, StoreError> {
    Ok(if answers.is_empty() {
        Date::from_unix_ms(0)
    } else {
        store.local_today()?
    })
}

fn state(
    catalog: &Catalog,
    deck: &Deck,
    card: &DeckCard,
    answers: &HashMap<String, Vec<CardAnswer>>,
    today: Date,
) -> CardState {
    let found = answers.get(&card.id).map_or(&[][..], Vec::as_slice);
    CardState {
        id: card.id.clone(),
        pack: card.pack.clone(),
        topic: deck.slug.clone(),
        topic_name: deck.topic.clone(),
        question: card.question.clone(),
        answer: card.answer.clone(),
        part: card.part.as_ref().map(|slug| PartRef {
            slug: slug.clone(),
            title: catalog.page_title(slug).map(str::to_owned),
        }),
        review: rule::review(found, today),
    }
}

/// How many of `cards` stand where: (known, due, new, mastered).
fn tally<'a>(cards: impl IntoIterator<Item = &'a CardState>) -> (usize, usize, usize, usize) {
    cards
        .into_iter()
        .fold((0, 0, 0, 0), |(known, due, new, mastered), card| {
            let standing = card.review.standing;
            (
                known + usize::from(card.review.known),
                due + usize::from(standing == Standing::Due),
                new + usize::from(standing == Standing::New),
                mastered + usize::from(standing == Standing::Mastered),
            )
        })
}

/// The parts `named` holds, each once: those of `lesson` in its order, then the others in the
/// order they first come in `named`.
fn part_order<'a>(
    lesson: impl IntoIterator<Item = &'a str>,
    named: impl IntoIterator<Item = &'a str>,
) -> Vec<&'a str> {
    let mut seen: Vec<&str> = Vec::new();
    for slug in named {
        if !seen.contains(&slug) {
            seen.push(slug);
        }
    }
    let mut ordered: Vec<&str> = Vec::with_capacity(seen.len());
    for slug in lesson {
        if seen.contains(&slug) && !ordered.contains(&slug) {
            ordered.push(slug);
        }
    }
    let rest: Vec<&str> = seen
        .into_iter()
        .filter(|slug| !ordered.contains(slug))
        .collect();
    ordered.extend(rest);
    ordered
}

/// The parts of a deck whose cards stand as `cards` do, in the lesson's order.
fn parts(catalog: &Catalog, deck: &Deck, cards: &[CardState]) -> Vec<PartSummary> {
    let named = cards
        .iter()
        .filter_map(|card| card.part.as_ref().map(|part| part.slug.as_str()));
    part_order(catalog.lesson_pages(deck.subject, &deck.topic), named)
        .into_iter()
        .map(|slug| {
            let of: Vec<&CardState> = cards
                .iter()
                .filter(|card| card.part.as_ref().is_some_and(|part| part.slug == slug))
                .collect();
            let (known, due, new, mastered) = tally(of.iter().copied());
            PartSummary {
                slug: slug.to_owned(),
                title: catalog.page_title(slug).map(str::to_owned),
                cards: of.len(),
                known,
                due,
                new,
                mastered,
            }
        })
        .collect()
}

fn summary(catalog: &Catalog, deck: &Deck, cards: &[CardState]) -> DeckSummary {
    let (known, due, new, mastered) = tally(cards);
    let earliest = cards
        .iter()
        .filter(|card| card.review.standing == Standing::Due)
        .filter_map(|card| Some((card.review.day?, card.review.days?)))
        .min();
    DeckSummary {
        subject: deck.subject,
        slug: deck.slug.clone(),
        topic: deck.topic.clone(),
        group: catalog
            .topic_on_path(deck.subject, &deck.topic)
            .and_then(|(_, group)| group.map(str::to_owned)),
        cards: cards.len(),
        known,
        due,
        new,
        mastered,
        answered_at: cards
            .iter()
            .filter_map(|card| card.review.last.map(|when| when.at))
            .max(),
        due_day: earliest.map(|(day, _)| day),
        due_days: earliest.map(|(_, days)| days),
        parts: parts(catalog, deck, cards),
    }
}

fn detail(
    catalog: &Catalog,
    deck: &Deck,
    answers: &HashMap<String, Vec<CardAnswer>>,
    today: Date,
) -> DeckDetail {
    let cards: Vec<CardState> = deck
        .cards
        .iter()
        .map(|card| state(catalog, deck, card, answers, today))
        .collect();
    DeckDetail {
        summary: summary(catalog, deck, &cards),
        cards,
    }
}

/// Every deck, of `subject` or of every subject, with where the user is in it: subject by
/// subject (Algorithms first), each in its learning path's order, the decks of topics off the
/// path after, by topic. With `due_only`, only the decks with a card due: what Today and Review
/// hold of the cards (S11).
pub fn decks(
    store: &Store,
    catalog: &Catalog,
    subject: Option<Subject>,
    due_only: bool,
) -> Result<Vec<DeckSummary>> {
    Ok(listed(store, catalog, subject, due_only)?)
}

/// The decks with a card due, in the order the review queue holds them (S11): the most overdue
/// first (the earliest day of a due card), then subject by subject in path order.
pub fn due_decks(store: &Store, catalog: &Catalog) -> Result<Vec<DeckSummary>, StoreError> {
    let mut found = listed(store, catalog, None, true)?;
    // Stable: a tie keeps the path's order.
    found.sort_by_key(|deck| deck.due_days);
    Ok(found)
}

pub(crate) fn listed(
    store: &Store,
    catalog: &Catalog,
    subject: Option<Subject>,
    due_only: bool,
) -> Result<Vec<DeckSummary>, StoreError> {
    let answers = store.card_answers()?;
    let today = today(store, &answers)?;
    let mut found: Vec<DeckSummary> = catalog
        .decks()
        .iter()
        .filter(|deck| subject.is_none_or(|subject| deck.subject == subject))
        .map(|deck| detail(catalog, deck, &answers, today).summary)
        .filter(|deck| !due_only || deck.due > 0)
        .collect();
    found.sort_by_cached_key(|deck| (deck.subject, place(catalog, deck.subject, &deck.topic)));
    Ok(found)
}

/// The deck of the topic `slug` of `subject`, with its cards.
pub fn deck(store: &Store, catalog: &Catalog, subject: Subject, slug: &str) -> Result<DeckDetail> {
    let deck = known_deck(catalog, subject, slug)?;
    let answers = store.card_answers()?;
    let today = today(store, &answers)?;
    Ok(detail(catalog, deck, &answers, today))
}

fn known_deck<'a>(catalog: &'a Catalog, subject: Subject, slug: &str) -> Result<&'a Deck> {
    catalog
        .deck(subject, slug)
        .ok_or_else(|| CardError::UnknownDeck {
            subject,
            topic: slug.to_owned(),
        })
}

/// Start a session of the deck of `slug`, or with `part` of the cards of the deck that come from
/// that lesson part (P5): its due cards, or with `every_card` all of them, in the deck's order.
/// Refused when no card of the deck comes from `part`, and when none is due and not every card
/// was asked for. Each card keeps its own days whatever the session is of.
pub fn start(
    store: &Store,
    catalog: &Catalog,
    subject: Subject,
    slug: &str,
    part: Option<&str>,
    every_card: bool,
) -> Result<Session> {
    let found = deck(store, catalog, subject, slug)?;
    if let Some(part) = part
        && !found.summary.parts.iter().any(|one| one.slug == part)
    {
        let parts = found
            .summary
            .parts
            .iter()
            .map(|one| format!("`{}`", one.slug))
            .collect::<Vec<_>>();
        return Err(CardError::UnknownPart {
            topic: slug.to_owned(),
            part: part.to_owned(),
            parts: if parts.is_empty() {
                "none".to_owned()
            } else {
                parts.join(", ")
            },
        });
    }
    let cards: Vec<String> = found
        .cards
        .iter()
        .filter(|card| part.is_none_or(|part| of_part(card, part)))
        .filter(|card| every_card || card.review.standing == Standing::Due)
        .map(|card| card.id.clone())
        .collect();
    if cards.is_empty() {
        return Err(match part {
            Some(part) => CardError::NothingDueInPart {
                topic: slug.to_owned(),
                part: part.to_owned(),
            },
            None => CardError::NothingDue(slug.to_owned()),
        });
    }
    let row = store.start_card_session(subject.as_str(), Some(slug), part, every_card, &cards)?;
    view(store, catalog, row)
}

/// Whether `card` comes from the lesson part `part`.
fn of_part(card: &CardState, part: &str) -> bool {
    card.part.as_ref().is_some_and(|one| one.slug == part)
}

/// Start a session of every due card of `subject`, across its decks: the section's own review
/// (S9, "Study the N due"). Deck by deck in the order [`decks`] lists them (the learning path's),
/// each deck's in its order. Each card keeps its own days, as in a deck's session. Refused when no
/// card of the subject is due.
pub fn start_due(store: &Store, catalog: &Catalog, subject: Subject) -> Result<Session> {
    let answers = store.card_answers()?;
    let today = today(store, &answers)?;
    let cards: Vec<String> = ordered_decks(catalog, subject)
        .into_iter()
        .flat_map(|deck| {
            deck.cards
                .iter()
                .filter(|card| {
                    state(catalog, deck, card, &answers, today).review.standing == Standing::Due
                })
                .map(|card| card.id.clone())
                .collect::<Vec<_>>()
        })
        .collect();
    if cards.is_empty() {
        return Err(CardError::NothingDueIn(subject));
    }
    let row = store.start_card_session(subject.as_str(), None, None, false, &cards)?;
    view(store, catalog, row)
}

/// The decks of `subject`, in the order [`decks`] lists them: the learning path's, then the decks
/// of topics off the path, by topic.
fn ordered_decks(catalog: &Catalog, subject: Subject) -> Vec<&Deck> {
    let mut found: Vec<&Deck> = catalog
        .decks()
        .iter()
        .filter(|deck| deck.subject == subject)
        .collect();
    found.sort_by_cached_key(|deck| place(catalog, deck.subject, &deck.topic));
    found
}

/// Where a deck of `topic` goes in its subject's list: its place on the learning path, then (off
/// the path) by topic.
fn place(catalog: &Catalog, subject: Subject, topic: &str) -> (usize, String) {
    let at = catalog
        .topic_on_path(subject, topic)
        .map_or(usize::MAX, |(at, _)| at);
    (at, crate::store::fold(topic))
}

/// The session `id`, as it stands.
pub fn session(store: &Store, catalog: &Catalog, id: i64) -> Result<Session> {
    let row = store
        .card_session(id)?
        .ok_or(CardError::UnknownSession(id))?;
    view(store, catalog, row)
}

/// What a session is of: its subject, the decks its cards may come from, and its own deck when it
/// is of one.
struct Scope<'a> {
    subject: Subject,
    decks: Vec<&'a Deck>,
    deck: Option<&'a Deck>,
}

impl<'a> Scope<'a> {
    /// What `row` is of, if a pack still has it: its deck, or every deck of its subject.
    fn of(catalog: &'a Catalog, row: &CardSessionRow) -> Result<Self> {
        let unknown = || CardError::UnknownDeck {
            subject: Subject::SystemDesign,
            topic: row.topic.clone().unwrap_or_default(),
        };
        let subject = Subject::parse(&row.subject).ok_or_else(unknown)?;
        Ok(match &row.topic {
            Some(topic) => {
                let deck = known_deck(catalog, subject, topic)?;
                Self {
                    subject,
                    decks: vec![deck],
                    deck: Some(deck),
                }
            }
            None => Self {
                subject,
                decks: ordered_decks(catalog, subject),
                deck: None,
            },
        })
    }

    /// The card `id` and its deck, if one of the decks still has it.
    fn find(&self, id: &str) -> Option<(&'a Deck, &'a DeckCard)> {
        self.decks
            .iter()
            .find_map(|deck| Some((*deck, deck.cards.iter().find(|card| card.id == id)?)))
    }

    /// The cards of `row` that its decks still have, in the session's order.
    fn loaded(&self, row: &CardSessionRow) -> Vec<String> {
        row.cards
            .iter()
            .filter(|id| self.find(id).is_some())
            .cloned()
            .collect()
    }
}

fn view(store: &Store, catalog: &Catalog, row: CardSessionRow) -> Result<Session> {
    let scope = Scope::of(catalog, &row)?;
    let answers = store.card_answers()?;
    let today = today(store, &answers)?;
    let ids = scope.loaded(&row);
    let given = store.card_session_answers(row.id)?;
    let left: Vec<String> = rule::pending(
        &ids,
        given
            .iter()
            .map(|answer| (answer.card.as_str(), answer.right)),
    )
    .into_iter()
    .map(str::to_owned)
    .collect();
    let cards: Vec<CardState> = ids
        .iter()
        .filter_map(|id| scope.find(id))
        .map(|(deck, card)| state(catalog, deck, card, &answers, today))
        .collect();
    let summaries: Vec<DeckSummary> = scope
        .decks
        .iter()
        .map(|deck| detail(catalog, deck, &answers, today).summary)
        .collect();
    // A part its deck's cards no longer come from is still the part the session is of, with none.
    let part = row.part.as_deref().map(|slug| {
        summaries
            .first()
            .and_then(|deck| deck.parts.iter().find(|part| part.slug == slug))
            .cloned()
            .unwrap_or_else(|| PartSummary {
                slug: slug.to_owned(),
                title: catalog.page_title(slug).map(str::to_owned),
                cards: 0,
                known: 0,
                due: 0,
                new: 0,
                mastered: 0,
            })
    });
    Ok(Session {
        id: row.id,
        subject: scope.subject,
        due: part.as_ref().map_or_else(
            || summaries.iter().map(|deck| deck.due).sum(),
            |part| part.due,
        ),
        part,
        deck: scope.deck.and(summaries.into_iter().next()),
        every_card: row.every_card,
        started_at: row.started_at,
        right: ids.len() - left.len(),
        wrong: given
            .iter()
            .filter(|answer| !answer.right && ids.contains(&answer.card))
            .count(),
        over: left.is_empty(),
        left,
        cards,
    })
}

/// Answer `card` of the session `id`, right or wrong, now. The card must be one the session has
/// left: a wrong one comes back before it ends, and a right one is done.
pub fn answer(
    store: &Store,
    catalog: &Catalog,
    id: i64,
    card: &str,
    right: bool,
) -> Result<Answered> {
    let row = store
        .card_session(id)?
        .ok_or(CardError::UnknownSession(id))?;
    let scope = Scope::of(catalog, &row)?;
    let mut refusal = None;
    let recorded = store.answer_card(id, card, right, |row, given| {
        let ids = scope.loaded(row);
        let left = rule::pending(
            &ids,
            given
                .iter()
                .map(|answer| (answer.card.as_str(), answer.right)),
        );
        if left.is_empty() {
            refusal = Some(CardError::SessionOver(id));
        } else if !left.contains(&card) {
            refusal = Some(CardError::NotLeft {
                session: id,
                card: card.to_owned(),
                left: left
                    .iter()
                    .map(|id| format!("`{id}`"))
                    .collect::<Vec<_>>()
                    .join(", "),
            });
        }
        refusal.is_none()
    })?;
    if recorded.is_none() {
        return Err(refusal.unwrap_or(CardError::UnknownSession(id)));
    }
    let session = session(store, catalog, id)?;
    let card = session
        .cards
        .iter()
        .find(|state| state.id == card)
        .cloned()
        .expect("the card answered is one of its session's");
    Ok(Answered { card, session })
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::part_order;

    #[test]
    fn parts_go_in_the_lesson_s_order_and_the_others_after() {
        let lesson = ["overview", "networking", "api-design", "caching"];
        let named = [
            "caching",
            "elsewhere",
            "networking",
            "caching",
            "networking",
        ];
        assert_eq!(
            part_order(lesson, named),
            ["networking", "caching", "elsewhere"]
        );
        assert!(part_order(lesson, []).is_empty());
    }

    proptest! {
        /// Each part named comes out once, none that is not named, those of the lesson first in
        /// its order and the rest in the order they were first named.
        #[test]
        fn every_part_named_comes_once_in_the_lesson_s_order(
            lesson in proptest::collection::vec(0_u8..8, 0..8),
            named in proptest::collection::vec(0_u8..12, 0..30),
        ) {
            let lesson: Vec<String> = lesson.iter().map(|n| format!("p{n}")).collect();
            let named: Vec<String> = named.iter().map(|n| format!("p{n}")).collect();
            let ordered = part_order(
                lesson.iter().map(String::as_str),
                named.iter().map(String::as_str),
            );
            let mut distinct: Vec<&str> = Vec::new();
            for slug in &named {
                if !distinct.contains(&slug.as_str()) {
                    distinct.push(slug);
                }
            }
            prop_assert_eq!(ordered.len(), distinct.len());
            for slug in &distinct {
                prop_assert!(ordered.contains(slug));
            }
            let in_lesson = |slug: &str| lesson.iter().any(|one| one == slug);
            let split = ordered.iter().take_while(|slug| in_lesson(slug)).count();
            prop_assert!(ordered[split..].iter().all(|slug| !in_lesson(slug)));
            let place = |slug: &str| lesson.iter().position(|one| one == slug).unwrap();
            prop_assert!(ordered[..split].windows(2).all(|w| place(w[0]) < place(w[1])));
            let first = |slug: &str| named.iter().position(|one| one == slug).unwrap();
            prop_assert!(ordered[split..].windows(2).all(|w| first(w[0]) < first(w[1])));
        }
    }
}
