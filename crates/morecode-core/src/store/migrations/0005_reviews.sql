-- Version 5: what the review queue needs beside the submissions. When a problem comes back is worked
-- out from all of it each time (`crate::reviews`) and never stored.

-- What the user chose by hand, one row for each choice: an older one still says whether the solve
-- after it was on time.
CREATE TABLE review_dates (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    slug    TEXT    NOT NULL,
    choice  TEXT    NOT NULL CHECK (choice IN ('day', 'never', 'auto')),
    day     TEXT    CHECK ((choice = 'day') = (day IS NOT NULL)),   -- YYYY-MM-DD, where the user is
    set_at  INTEGER NOT NULL
);
CREATE INDEX review_dates_by_slug ON review_dates (slug, id);

CREATE TABLE attempt_events (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    slug     TEXT    NOT NULL,
    what     TEXT    NOT NULL CHECK (what IN ('review_started', 'hint', 'solution', 'submission')),
    made_at  INTEGER CHECK ((what = 'submission') = (made_at IS NOT NULL)),   -- when the code that was opened was recorded
    at       INTEGER NOT NULL
);
CREATE INDEX attempt_events_by_slug ON attempt_events (slug, id);

-- Code that was in the editor and never run, kept when something else took its place.
CREATE TABLE not_run (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,   -- AUTOINCREMENT: an id is never reused
    slug        TEXT    NOT NULL,
    language    TEXT    NOT NULL,
    code        TEXT    NOT NULL,
    created_at  INTEGER NOT NULL
);
CREATE INDEX not_run_by_slug ON not_run (slug, id);

-- All that the review queue reads of a Submit, so that it never reads the code beside it.
CREATE INDEX submits_by_slug
    ON submissions (slug, created_at, id, verdict, solve_time_seconds) WHERE mode = 'submit';
