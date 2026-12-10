-- Version 1: the user tables. They hold the only data that cannot be recreated, so they never
-- reference the index tables, which are dropped and rebuilt from the packs.
-- Times are milliseconds since the Unix epoch (UTC); durations carry their unit in the name.

CREATE TABLE submissions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,   -- AUTOINCREMENT: an id is never reused
    slug        TEXT    NOT NULL,
    language    TEXT    NOT NULL,
    mode        TEXT    NOT NULL CHECK (mode IN ('run', 'submit')),
    code        TEXT    NOT NULL,
    verdict     TEXT    NOT NULL,
    passed      INTEGER NOT NULL CHECK (passed >= 0),
    total       INTEGER NOT NULL CHECK (total >= 0),
    runtime_ns  INTEGER CHECK (runtime_ns >= 0),
    memory_kb   INTEGER CHECK (memory_kb >= 0),
    ref_ratio   REAL,                                -- runtime over the reference solution's
    error       TEXT,                                -- why no case ran: a syntax error, a sandbox failure
    created_at  INTEGER NOT NULL
);
CREATE INDEX submissions_by_slug ON submissions (slug, id);

CREATE TABLE submission_cases (
    submission  INTEGER NOT NULL REFERENCES submissions (id) ON DELETE CASCADE,
    case_index  INTEGER NOT NULL CHECK (case_index >= 0),   -- the order the cases ran in
    name        TEXT    NOT NULL,                           -- which case: a pack case or a custom one
    verdict     TEXT    NOT NULL,
    time_ns     INTEGER CHECK (time_ns >= 0),
    memory_kb   INTEGER CHECK (memory_kb >= 0),
    input       TEXT,
    expected    TEXT,
    output      TEXT,
    stderr      TEXT,
    PRIMARY KEY (submission, case_index)
) WITHOUT ROWID;

CREATE TABLE progress (
    slug             TEXT    PRIMARY KEY NOT NULL,
    status           TEXT    NOT NULL CHECK (status IN ('todo', 'attempted', 'solved')),
    starred          INTEGER NOT NULL CHECK (starred IN (0, 1)),
    best_submission  INTEGER REFERENCES submissions (id) ON DELETE SET NULL,
    solved_at        INTEGER,
    time_spent_ms    INTEGER NOT NULL CHECK (time_spent_ms >= 0)
) WITHOUT ROWID;

CREATE TABLE drafts (
    slug        TEXT    NOT NULL,
    language    TEXT    NOT NULL,
    code        TEXT    NOT NULL,
    updated_at  INTEGER NOT NULL,
    PRIMARY KEY (slug, language)
) WITHOUT ROWID;

CREATE TABLE custom_cases (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    slug               TEXT    NOT NULL,
    input              TEXT    NOT NULL,
    expected           TEXT,                                   -- NULL: run without checking
    origin             TEXT    NOT NULL CHECK (origin IN ('typed', 'kept')),
    source_submission  INTEGER REFERENCES submissions (id) ON DELETE SET NULL,
    created_at         INTEGER NOT NULL
);
CREATE INDEX custom_cases_by_slug ON custom_cases (slug, id);

CREATE TABLE settings (
    key         TEXT    PRIMARY KEY NOT NULL,
    value       TEXT    NOT NULL,                              -- JSON
    updated_at  INTEGER NOT NULL
) WITHOUT ROWID;
