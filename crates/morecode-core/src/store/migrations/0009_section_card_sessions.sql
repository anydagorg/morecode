-- Version 9: a card session of a whole section (S9), every due card of a subject across its decks.
-- Its `topic` is NULL. SQLite cannot drop a NOT NULL, so both tables are made again, sessions first
-- then answers, which keeps them in that order for a reset and a restore. Every row keeps its id,
-- and each table keeps its high-water mark of ids, so an id a reset removed is still never reused.
CREATE TABLE card_sessions_new (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,   -- AUTOINCREMENT: an id is never reused
    subject     TEXT    NOT NULL,                    -- the deck's subject, `system-design`
    topic       TEXT,                                -- the deck's topic, as a slug; NULL for every due card of the subject
    every_card  INTEGER NOT NULL CHECK (every_card IN (0, 1)),   -- every card, or the due ones
    cards       TEXT    NOT NULL,                    -- the card ids, as a JSON array, in order
    started_at  INTEGER NOT NULL,
    CHECK (topic IS NOT NULL OR every_card = 0)      -- a section's session is of its due cards
);
INSERT INTO card_sessions_new (id, subject, topic, every_card, cards, started_at)
    SELECT id, subject, topic, every_card, cards, started_at FROM card_sessions ORDER BY id;

CREATE TABLE card_answers_new (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    session   INTEGER NOT NULL REFERENCES card_sessions (id) ON DELETE CASCADE,
    card      TEXT    NOT NULL,
    right     INTEGER NOT NULL CHECK (right IN (0, 1)),
    at        INTEGER NOT NULL
);
INSERT INTO card_answers_new (id, session, card, right, at)
    SELECT id, session, card, right, at FROM card_answers ORDER BY id;

DELETE FROM sqlite_sequence WHERE name IN ('card_sessions_new', 'card_answers_new');
INSERT INTO sqlite_sequence (name, seq)
    SELECT name || '_new', seq FROM sqlite_sequence WHERE name IN ('card_sessions', 'card_answers');

DROP TABLE card_answers;
DROP TABLE card_sessions;
ALTER TABLE card_sessions_new RENAME TO card_sessions;
ALTER TABLE card_answers_new RENAME TO card_answers;
CREATE INDEX card_answers_by_card ON card_answers (card, at, id);
CREATE INDEX card_answers_by_session ON card_answers (session, id);
