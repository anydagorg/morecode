//! `card_sessions` and `card_answers`: the flashcard sessions started and every card answered in
//! them. When a card comes back is worked out from its answers by [`crate::cards`]; this is storage
//! only.
//!
//! A row names a card and a topic by its id and slug, and no table, so a card that leaves every
//! pack keeps its answers, and they count again if it comes back.

use std::collections::HashMap;

use rusqlite::{OptionalExtension, Row, params};

use super::Store;
use super::clock::{Date, local_date_sql};
use super::error::{Result, StoreError};
use super::reviews::Moment;

/// A session as it was started: a deck's cards, or the due cards of every deck of a subject, in the
/// order to show them.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CardSessionRow {
    pub id: i64,
    /// The deck's subject, as `pack.toml` writes it (`system-design`).
    pub subject: String,
    /// The deck's topic, as a slug; `None` for a session of the whole subject's due cards (S9).
    pub topic: Option<String>,
    /// The lesson part of the deck its cards come from, as the wiki page's slug; `None` for a
    /// session of a whole deck or subject (P5).
    pub part: Option<String>,
    /// It has every card of the deck, not only those that were due. Never for a whole subject.
    pub every_card: bool,
    /// The ids of its cards, in order.
    pub cards: Vec<String>,
    /// When it was started, in milliseconds since the Unix epoch.
    pub started_at: i64,
}

/// A card answered in a session.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CardAnswer {
    /// The session it was answered in.
    pub session: i64,
    pub card: String,
    /// Whether the user got it right.
    pub right: bool,
    pub when: Moment,
}

fn answers_sql(filter: &str) -> String {
    format!(
        "SELECT session, card, right, at, {} FROM card_answers{filter} ORDER BY at, id",
        local_date_sql("at")
    )
}

fn answer(row: &Row<'_>) -> rusqlite::Result<CardAnswer> {
    Ok(CardAnswer {
        session: row.get(0)?,
        card: row.get(1)?,
        right: row.get(2)?,
        when: Moment {
            at: row.get(3)?,
            day: row.get(4)?,
        },
    })
}

fn session(row: &Row<'_>) -> rusqlite::Result<(CardSessionRow, String)> {
    Ok((
        CardSessionRow {
            id: row.get(0)?,
            subject: row.get(1)?,
            topic: row.get(2)?,
            part: row.get(6)?,
            every_card: row.get(3)?,
            cards: Vec::new(),
            started_at: row.get(5)?,
        },
        row.get(4)?,
    ))
}

const SESSION_SQL: &str = "SELECT id, subject, topic, every_card, cards, started_at, part \
     FROM card_sessions WHERE id = ?1";

impl Store {
    /// Start a session of `cards`, now: of the deck of `topic` of `subject` (with `part`, of its
    /// cards from that lesson part), or with no `topic` of due cards of every deck of `subject`
    /// (then `part` must be `None` and `every_card` false).
    pub fn start_card_session(
        &self,
        subject: &str,
        topic: Option<&str>,
        part: Option<&str>,
        every_card: bool,
        cards: &[String],
    ) -> Result<CardSessionRow> {
        let ids = serde_json::to_string(cards).expect("strings are JSON");
        let tx = self.write()?;
        // Read after the lock is taken, so times follow the order of the writes.
        let now = self.now_ms();
        tx.execute(
            "INSERT INTO card_sessions (subject, topic, part, every_card, cards, started_at) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![subject, topic, part, every_card, ids, now],
        )?;
        let id = tx.last_insert_rowid();
        tx.commit()?;
        Ok(CardSessionRow {
            id,
            subject: subject.to_owned(),
            topic: topic.map(str::to_owned),
            part: part.map(str::to_owned),
            every_card,
            cards: cards.to_vec(),
            started_at: now,
        })
    }

    /// The session `id`, if there is one.
    pub fn card_session(&self, id: i64) -> Result<Option<CardSessionRow>> {
        let found = self
            .conn
            .prepare_cached(SESSION_SQL)?
            .query_row([id], session)
            .optional()?;
        found.map(with_cards).transpose()
    }

    /// The answers given in the session `id`, oldest first.
    pub fn card_session_answers(&self, id: i64) -> Result<Vec<CardAnswer>> {
        let mut stmt = self
            .conn
            .prepare_cached(&answers_sql(" WHERE session = ?1"))?;
        let rows = stmt
            .query_map([id], answer)?
            .collect::<rusqlite::Result<_>>()?;
        Ok(rows)
    }

    /// Every answer of every card, by card, each card's oldest first.
    pub fn card_answers(&self) -> Result<HashMap<String, Vec<CardAnswer>>> {
        let mut stmt = self.conn.prepare_cached(&answers_sql(""))?;
        let mut by_card: HashMap<String, Vec<CardAnswer>> = HashMap::new();
        for found in stmt.query_map([], answer)? {
            let found = found?;
            by_card.entry(found.card.clone()).or_default().push(found);
        }
        Ok(by_card)
    }

    /// The calendar day, where the user is, of the cards answered: one date for each card on each
    /// day it was answered, however often, in no order.
    pub fn card_answer_days(&self) -> Result<Vec<Date>> {
        let mut stmt = self.conn.prepare_cached(&format!(
            "SELECT DISTINCT {}, card FROM card_answers",
            local_date_sql("at")
        ))?;
        let days = stmt
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?;
        Ok(days)
    }

    /// Record `card` answered `right` (or not) in the session `id`, now, if `may` allows it
    /// given the session and its answers so far; both are read under the write lock, so two
    /// answers at once cannot both be let in. `None` when there is no such session or `may`
    /// refuses.
    pub fn answer_card(
        &self,
        id: i64,
        card: &str,
        right: bool,
        may: impl FnOnce(&CardSessionRow, &[CardAnswer]) -> bool,
    ) -> Result<Option<CardAnswer>> {
        let tx = self.write()?;
        let Some(found) = tx.query_row(SESSION_SQL, [id], session).optional()? else {
            return Ok(None);
        };
        let found = with_cards(found)?;
        let so_far = {
            let mut stmt = tx.prepare(&answers_sql(" WHERE session = ?1"))?;
            stmt.query_map([id], answer)?
                .collect::<rusqlite::Result<Vec<_>>>()?
        };
        if !may(&found, &so_far) {
            return Ok(None);
        }
        let now = self.now_ms();
        tx.execute(
            "INSERT INTO card_answers (session, card, right, at) VALUES (?1, ?2, ?3, ?4)",
            params![id, card, right, now],
        )?;
        let day = tx.query_row(&format!("SELECT {}", local_date_sql("?1")), [now], |row| {
            row.get(0)
        })?;
        tx.commit()?;
        Ok(Some(CardAnswer {
            session: id,
            card: card.to_owned(),
            right,
            when: Moment { at: now, day },
        }))
    }
}

fn with_cards((mut row, ids): (CardSessionRow, String)) -> Result<CardSessionRow> {
    row.cards = serde_json::from_str(&ids).map_err(|error| {
        StoreError::Sqlite(rusqlite::Error::FromSqlConversionFailure(
            4,
            rusqlite::types::Type::Text,
            Box::new(error),
        ))
    })?;
    Ok(row)
}
