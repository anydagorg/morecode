//! Flashcards: each topic's deck, where each card stands, and sessions of them (S6, S7).

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use morecode_core::cards::{
    self, Answered, CardState, DeckDetail, DeckSummary, PartSummary, Session, Standing,
};
use morecode_core::catalog::{Catalog, Subject as CoreSubject};
use morecode_core::reviews::IfPassed;
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use super::subjects::{Subject, chosen};
use crate::error::{ApiError, ApiJson, ApiPath, ApiQuery, Failures};
use crate::state::AppState;

/// Where a card stands. `new` was never answered; `due` has its day come, or was answered wrong
/// last; `coming` comes back on a later day; `mastered` was answered right on day 30 and does not
/// come back.
#[derive(Debug, Clone, Copy, Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub(crate) enum CardStanding {
    New,
    Due,
    Coming,
    Mastered,
}

impl From<Standing> for CardStanding {
    fn from(of: Standing) -> Self {
        match of {
            Standing::New => Self::New,
            Standing::Due => Self::Due,
            Standing::Coming => Self::Coming,
            Standing::Mastered => Self::Mastered,
        }
    }
}

/// What a right answer today gives a card: it comes back after `days` (1, 3, 7 or 30), or it is
/// mastered.
#[derive(Clone, Copy, Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub(crate) enum IfRight {
    Days {
        /// 1, 3, 7 or 30.
        days: u32,
    },
    Mastered,
}

impl From<IfPassed> for IfRight {
    fn from(of: IfPassed) -> Self {
        match of {
            IfPassed::Days(days) => Self::Days { days },
            IfPassed::Mastered => Self::Mastered,
        }
    }
}

/// The lesson part a card comes from: a wiki page of its topic.
#[derive(Serialize, ToSchema)]
pub(crate) struct CardPart {
    /// The page's slug: `GET /api/wiki/{slug}` reads it.
    slug: String,
    /// Its title; null when no installed pack has the page.
    #[schema(required = true)]
    title: Option<String>,
}

/// A flashcard, and where it stands. Days are calendar days where the user is.
#[derive(Serialize, ToSchema)]
pub(crate) struct Card {
    /// Unique across the installed packs; what `POST /api/card-sessions/{id}/answers` names.
    id: String,
    /// The pack it comes from.
    pack: String,
    /// Its deck's topic, as a slug.
    topic: String,
    /// Its deck's topic, as the pack names it (`Caching`): a session of a whole subject shows it.
    topic_name: String,
    /// Markdown.
    question: String,
    /// Markdown.
    answer: String,
    /// The lesson part it comes from; null when the pack names none.
    #[schema(required = true)]
    part: Option<CardPart>,
    state: CardStanding,
    /// Its last answer was right. A wrong answer takes it away until the next right one.
    known: bool,
    /// The day it comes back, as `2027-01-04`; null unless it is `coming` or `due`. A card answered
    /// wrong is due from the day of that answer.
    #[schema(required = true)]
    day: Option<String>,
    /// How many days from today `day` is; negative when late.
    #[schema(required = true)]
    days: Option<i64>,
    /// The step its last right answer put it on, 0 to 3 (day 1, 3, 7 and 30); null when it is new,
    /// was answered wrong last, or is mastered.
    #[schema(required = true)]
    step: Option<u32>,
    if_right: IfRight,
    /// When it was last answered, in milliseconds since the Unix epoch.
    #[schema(required = true)]
    answered_at: Option<i64>,
    /// How many times it was answered.
    answers: usize,
}

impl From<CardState> for Card {
    fn from(of: CardState) -> Self {
        let review = of.review;
        Self {
            id: of.id,
            pack: of.pack,
            topic: of.topic,
            topic_name: of.topic_name,
            question: of.question,
            answer: of.answer,
            part: of.part.map(|part| CardPart {
                slug: part.slug,
                title: part.title,
            }),
            state: review.standing.into(),
            known: review.known,
            day: review.day.map(|day| day.to_string()),
            days: review.days,
            step: review.step,
            if_right: review.if_right.into(),
            answered_at: review.last.map(|when| when.at),
            answers: review.answers,
        }
    }
}

/// A lesson part of a deck: the deck's cards that come from that wiki page, and how far the user
/// is in them.
#[derive(Serialize, ToSchema)]
pub(crate) struct DeckPart {
    /// The page's slug: what `part` of `POST /api/decks/{subject}/{topic}/sessions` takes.
    slug: String,
    /// Its title (`Networking`); null when no installed pack has the page.
    #[schema(required = true)]
    title: Option<String>,
    /// How many of the deck's cards come from it.
    cards: usize,
    /// How many of them are known: their last answer was right.
    known: usize,
    /// How many of them are due.
    due: usize,
    /// How many of them were never answered.
    new: usize,
    /// How many of them are mastered.
    mastered: usize,
}

impl From<PartSummary> for DeckPart {
    fn from(of: PartSummary) -> Self {
        Self {
            slug: of.slug,
            title: of.title,
            cards: of.cards,
            known: of.known,
            due: of.due,
            new: of.new,
            mastered: of.mastered,
        }
    }
}

/// A topic's deck, and how far the user is in it.
#[derive(Serialize, ToSchema)]
pub(crate) struct DeckState {
    subject: Subject,
    /// The topic as a slug: with `subject`, what addresses the deck.
    topic: String,
    /// The topic as the pack names it (`Caching`).
    name: String,
    /// Its group on the subject's learning path (`Building blocks`); null when the path has
    /// none or does not have the topic.
    #[schema(required = true)]
    group: Option<String>,
    /// How many cards it has.
    cards: usize,
    /// How many are known: their last answer was right ("6 of 14 known").
    known: usize,
    /// How many are due: their day has come, or their last answer was wrong.
    due: usize,
    /// How many were never answered.
    new: usize,
    /// How many are mastered.
    mastered: usize,
    /// When one of its cards was last answered, in milliseconds since the Unix epoch.
    #[schema(required = true)]
    answered_at: Option<i64>,
    /// The earliest day of its due cards, as `2027-01-04`: how overdue it is, which places it
    /// among the problems in the review queue. Null when none is due.
    #[schema(required = true)]
    due_day: Option<String>,
    /// How many days from today `due_day` is: 0 or less (negative when late). Null when none is
    /// due.
    #[schema(required = true)]
    due_days: Option<i64>,
    /// The lesson parts its cards come from, each once, in the lesson's order (`GET /api/path`);
    /// a part that is not in the lesson comes after. A card with no part is counted in the deck
    /// only, so the parts' `cards` add up to the deck's cards that have a part.
    parts: Vec<DeckPart>,
}

impl From<DeckSummary> for DeckState {
    fn from(of: DeckSummary) -> Self {
        Self {
            subject: of.subject.into(),
            topic: of.slug,
            name: of.topic,
            group: of.group,
            cards: of.cards,
            known: of.known,
            due: of.due,
            new: of.new,
            mastered: of.mastered,
            answered_at: of.answered_at,
            due_day: of.due_day.map(|day| day.to_string()),
            due_days: of.due_days,
            parts: of.parts.into_iter().map(Into::into).collect(),
        }
    }
}

/// A deck with its cards.
#[derive(Serialize, ToSchema)]
pub(crate) struct Deck {
    deck: DeckState,
    /// In the deck's order.
    cards: Vec<Card>,
}

impl From<DeckDetail> for Deck {
    fn from(of: DeckDetail) -> Self {
        Self {
            deck: of.summary.into(),
            cards: of.cards.into_iter().map(Into::into).collect(),
        }
    }
}

/// A session of a deck's cards, or of every due card of a subject (its section's "Study the N
/// due"), and what is left of it.
#[derive(Serialize, ToSchema)]
pub(crate) struct CardSession {
    id: i64,
    subject: Subject,
    /// The deck, as it stands now; null for a session of every due card of `subject`, whose cards
    /// each name their topic.
    #[schema(required = true)]
    deck: Option<DeckState>,
    /// The part of the deck it is of, as it stands now; null for a session of a whole deck or
    /// subject.
    #[schema(required = true)]
    part: Option<DeckPart>,
    /// How many cards of its part, its deck, or its subject are due now.
    due: usize,
    /// It has every card of the deck (or of its part); otherwise the cards that were due when it
    /// started. Never for a subject's session.
    every_card: bool,
    /// When it was started, in milliseconds since the Unix epoch.
    started_at: i64,
    /// Its cards, in the order it started with, as they stand now.
    cards: Vec<Card>,
    /// The ids of the cards it has left, in the order to show them: those not answered yet, then
    /// those answered wrong, so a wrong card comes back before the session ends.
    left: Vec<String>,
    /// The id of the card to show next: the first of `left`; null when it is over.
    #[schema(required = true)]
    next: Option<String>,
    /// How many of its cards are done: their last answer in it was right.
    right: usize,
    /// How many wrong answers were given in it.
    wrong: usize,
    /// Every card's last answer in it is right.
    over: bool,
}

impl From<Session> for CardSession {
    fn from(of: Session) -> Self {
        Self {
            id: of.id,
            subject: of.subject.into(),
            deck: of.deck.map(Into::into),
            part: of.part.map(Into::into),
            due: of.due,
            every_card: of.every_card,
            started_at: of.started_at,
            cards: of.cards.into_iter().map(Into::into).collect(),
            next: of.left.first().cloned(),
            left: of.left,
            right: of.right,
            wrong: of.wrong,
            over: of.over,
        }
    }
}

/// A card just answered, and its session.
#[derive(Serialize, ToSchema)]
pub(crate) struct CardAnswered {
    /// The card as it stands now: `due` when it was wrong, `coming` (or `mastered`) when right.
    card: Card,
    session: CardSession,
}

impl From<Answered> for CardAnswered {
    fn from(of: Answered) -> Self {
        Self {
            card: of.card.into(),
            session: of.session.into(),
        }
    }
}

impl From<cards::CardError> for ApiError {
    fn from(error: cards::CardError) -> Self {
        use cards::CardError;
        let message = error.to_string();
        match error {
            CardError::Catalog(error) => error.into(),
            CardError::UnknownDeck { .. } => Self::not_found("unknown_deck", message),
            CardError::UnknownPart { .. } => Self::not_found("unknown_part", message),
            CardError::NothingDue(_)
            | CardError::NothingDueIn(_)
            | CardError::NothingDueInPart { .. } => Self::refused("nothing_due", message),
            CardError::UnknownSession(_) => Self::not_found("unknown_session", message),
            CardError::SessionOver(_) => Self::refused("session_over", message),
            CardError::NotLeft { .. } => Self::refused("card_not_left", message),
        }
    }
}

#[derive(Debug, Default, Deserialize, IntoParams)]
#[into_params(parameter_in = Query)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct DecksQuery {
    /// Only the decks of this subject; every subject's when left out. One no installed pack
    /// teaches is 404 `unknown_subject`.
    subject: Option<Subject>,
    /// Only the decks with a card due, as Today and Review list them.
    due: bool,
}

#[utoipa::path(
    get, path = "/api/decks", operation_id = "listDecks", tag = "cards",
    summary = "List the decks of flashcards, one per topic, with how many cards are known and due",
    params(DecksQuery),
    responses((status = 200, description = "Subject by subject, Algorithms first, each in its learning path's order", body = Vec<DeckState>), Failures),
)]
pub(crate) async fn list(
    State(state): State<AppState>,
    ApiQuery(query): ApiQuery<DecksQuery>,
) -> Result<Json<Vec<DeckState>>, ApiError> {
    let decks = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = query
                .subject
                .map(|subject| chosen(&catalog, Some(subject)))
                .transpose()?;
            app.store(|store| cards::decks(store, &catalog, subject, query.due))
        })
        .await?;
    Ok(Json(decks.into_iter().map(Into::into).collect()))
}

/// The subject of a deck's address, which must be one an installed pack teaches.
fn subject_of(catalog: &Catalog, subject: &str) -> Result<CoreSubject, ApiError> {
    let unknown = || {
        ApiError::not_found(
            "unknown_subject",
            format!("no installed pack teaches `{subject}`"),
        )
    };
    let parsed = CoreSubject::parse(subject).ok_or_else(unknown)?;
    chosen(catalog, Some(parsed.into()))
}

#[utoipa::path(
    get, path = "/api/decks/{subject}/{topic}", operation_id = "getDeck", tag = "cards",
    summary = "Read a topic's deck: every card with its question, its answer and where it stands",
    params(
        ("subject" = Subject, Path, description = "The deck's subject"),
        ("topic" = String, Path, description = "The topic as a slug, as `GET /api/decks` and `GET /api/path` give it"),
    ),
    responses((status = 200, description = "The deck", body = Deck), Failures),
)]
pub(crate) async fn get_one(
    State(state): State<AppState>,
    ApiPath((subject, topic)): ApiPath<(String, String)>,
) -> Result<Json<Deck>, ApiError> {
    let deck = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = subject_of(&catalog, &subject)?;
            app.store(|store| cards::deck(store, &catalog, subject, &topic))
        })
        .await?;
    Ok(Json(deck.into()))
}

/// What to study.
#[derive(Debug, Default, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewCardSession {
    /// Every card of the deck (or of `part`), in its order; false (or left out) for the due ones
    /// only, which is 422 `nothing_due` when none is.
    #[serde(default)]
    every_card: bool,
    /// Only the cards that come from this lesson part, a wiki page's slug as the deck's `parts`
    /// give it; the whole deck when left out. One no card of the deck comes from is 404
    /// `unknown_part`.
    part: Option<String>,
}

#[utoipa::path(
    post, path = "/api/decks/{subject}/{topic}/sessions", operation_id = "startCardSession", tag = "cards",
    summary = "Start a session of a deck, or of one lesson part of it: its due cards, or every card",
    params(
        ("subject" = Subject, Path, description = "The deck's subject"),
        ("topic" = String, Path, description = "The topic as a slug"),
    ),
    request_body(content = Option<NewCardSession>, description = "Left out: the due cards"),
    responses((status = 201, description = "The session, with its first card in `next`", body = CardSession), Failures),
)]
pub(crate) async fn start(
    State(state): State<AppState>,
    ApiPath((subject, topic)): ApiPath<(String, String)>,
    new: Option<ApiJson<NewCardSession>>,
) -> Result<(StatusCode, Json<CardSession>), ApiError> {
    let new = new.map(|ApiJson(new)| new).unwrap_or_default();
    let session = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = subject_of(&catalog, &subject)?;
            app.store(|store| {
                cards::start(
                    store,
                    &catalog,
                    subject,
                    &topic,
                    new.part.as_deref(),
                    new.every_card,
                )
            })
        })
        .await?;
    Ok((StatusCode::CREATED, Json(session.into())))
}

/// Which section to review.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct NewDueSession {
    /// The subject whose due cards to study, across its decks. One no installed pack teaches is
    /// 404 `unknown_subject`.
    subject: Subject,
}

#[utoipa::path(
    post, path = "/api/card-sessions", operation_id = "startDueCardSession", tag = "cards",
    summary = "Start a session of every due card of a subject, across its decks: its section's \"Study the N due\"",
    description = "Deck by deck in the learning path's order, each deck's cards in its order. Each card \
                   keeps its own days, as in a deck's session, and a wrong one comes back before the \
                   session ends. 422 `nothing_due` when no card of the subject is due.",
    request_body = NewDueSession,
    responses((status = 201, description = "The session, with `deck` null and its first card in `next`", body = CardSession), Failures),
)]
pub(crate) async fn start_due(
    State(state): State<AppState>,
    ApiJson(new): ApiJson<NewDueSession>,
) -> Result<(StatusCode, Json<CardSession>), ApiError> {
    let session = state
        .blocking(move |app| {
            let catalog = app.catalog();
            let subject = chosen(&catalog, Some(new.subject))?;
            app.store(|store| cards::start_due(store, &catalog, subject))
        })
        .await?;
    Ok((StatusCode::CREATED, Json(session.into())))
}

#[utoipa::path(
    get, path = "/api/card-sessions/{id}", operation_id = "getCardSession", tag = "cards",
    summary = "See a card session: its cards, what it has left and the next card",
    params(("id" = i64, Path)),
    responses((status = 200, description = "The session", body = CardSession), Failures),
)]
pub(crate) async fn get_session(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
) -> Result<Json<CardSession>, ApiError> {
    let session = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| cards::session(store, &catalog, id))
        })
        .await?;
    Ok(Json(session.into()))
}

/// An answer to a card.
#[derive(Debug, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub(crate) struct CardAnswer {
    /// The card's id: one the session has left (422 `card_not_left` if not).
    card: String,
    /// The user got it right. A wrong card comes back before the session ends and starts its days
    /// again; a right one comes back on day 1, 3, 7 and 30.
    right: bool,
}

#[utoipa::path(
    post, path = "/api/card-sessions/{id}/answers", operation_id = "answerCard", tag = "cards",
    summary = "Answer a card of a session, right or wrong",
    params(("id" = i64, Path)),
    request_body = CardAnswer,
    responses((status = 200, description = "The card as it stands now, and the session", body = CardAnswered), Failures),
)]
pub(crate) async fn answer(
    State(state): State<AppState>,
    ApiPath(id): ApiPath<i64>,
    ApiJson(given): ApiJson<CardAnswer>,
) -> Result<Json<CardAnswered>, ApiError> {
    let answered = state
        .blocking(move |app| {
            let catalog = app.catalog();
            app.store(|store| cards::answer(store, &catalog, id, &given.card, given.right))
        })
        .await?;
    Ok(Json(answered.into()))
}
