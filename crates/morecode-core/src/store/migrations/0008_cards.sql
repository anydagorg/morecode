-- Version 8: flashcards. A session is the cards of a deck it started with; an answer is a card
-- answered right or wrong in one. When a card comes back is worked out from its answers each time
-- (`crate::cards`) and never stored. `card` and `topic` name no table: a card that leaves every pack
-- keeps its answers, and they count again if it comes back.
CREATE TABLE card_sessions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,   -- AUTOINCREMENT: an id is never reused
    subject     TEXT    NOT NULL,                    -- the deck's subject, `system-design`
    topic       TEXT    NOT NULL,                    -- the deck's topic, as a slug
    every_card  INTEGER NOT NULL CHECK (every_card IN (0, 1)),   -- every card, or the due ones
    cards       TEXT    NOT NULL,                    -- the card ids, as a JSON array, in order
    started_at  INTEGER NOT NULL
);

CREATE TABLE card_answers (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    session   INTEGER NOT NULL REFERENCES card_sessions (id) ON DELETE CASCADE,
    card      TEXT    NOT NULL,
    right     INTEGER NOT NULL CHECK (right IN (0, 1)),
    at        INTEGER NOT NULL
);
CREATE INDEX card_answers_by_card ON card_answers (card, at, id);
CREATE INDEX card_answers_by_session ON card_answers (session, id);
