-- Version 3: the user's own problem sets. The packs' sets are read from files and not stored.
-- Like the other user tables they refer to no index table, so an item stays when its problem
-- leaves its pack.

CREATE TABLE sets (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,   -- AUTOINCREMENT: an id is never reused
    title        TEXT    NOT NULL,
    description  TEXT    NOT NULL,
    created_at   INTEGER NOT NULL
);

CREATE TABLE set_items (
    set_id    INTEGER NOT NULL REFERENCES sets (id) ON DELETE CASCADE,
    slug      TEXT    NOT NULL,
    position  INTEGER NOT NULL CHECK (position >= 0),   -- from 0, without gaps
    PRIMARY KEY (set_id, slug)
) WITHOUT ROWID;
