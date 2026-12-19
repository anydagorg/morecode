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
    /// How many cards of what it is of (its deck, or its subject) are due now.
    pub due: usize,
    /// It has every card of the deck, not only the due ones. Never for a whole subject.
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

fn summary(catalog: &Catalog, deck: &Deck, cards: &[CardState]) -> DeckSummary {
    let count = |standing| {
        cards
            .iter()
            .filter(|card| card.review.standing == standing)
            .count()
    };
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
        known: cards.iter().filter(|card| card.review.known).count(),
        due: count(Standing::Due),
        new: count(Standing::New),
        mastered: count(Standing::Mastered),
        answered_at: cards
            .iter()
            .filter_map(|card| card.review.last.map(|when| when.at))
            .max(),
        due_day: earliest.map(|(day, _)| day),
        due_days: earliest.map(|(_, days)| days),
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

/// Start a session of the deck of `slug`: its due cards, or with `every_card` all of them, in the
/// deck's order. Refused when none is due and not every card was asked for.
pub fn start(
    store: &Store,
    catalog: &Catalog,
    subject: Subject,
    slug: &str,
    every_card: bool,
) -> Result<Session> {
    let found = deck(store, catalog, subject, slug)?;
    let cards: Vec<String> = found
        .cards
        .iter()
        .filter(|card| every_card || card.review.standing == Standing::Due)
        .map(|card| card.id.clone())
        .collect();
    if cards.is_empty() {
        return Err(CardError::NothingDue(slug.to_owned()));
    }
    let row = store.start_card_session(subject.as_str(), Some(slug), every_card, &cards)?;
    view(store, catalog, row)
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
    let row = store.start_card_session(subject.as_str(), None, false, &cards)?;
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
    Ok(Session {
        id: row.id,
        subject: scope.subject,
        due: summaries.iter().map(|deck| deck.due).sum(),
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
