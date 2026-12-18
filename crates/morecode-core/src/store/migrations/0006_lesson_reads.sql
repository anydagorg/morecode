-- Version 6: the read mark of a wiki lesson. One row for each time a lesson is marked read; unmarking
-- deletes the lesson's rows. `slug` names no table: a page that leaves every pack keeps its mark,
-- and it reads as marked again if the page comes back.
CREATE TABLE lesson_reads (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    slug     TEXT    NOT NULL,
    read_at  INTEGER NOT NULL
);
CREATE INDEX lesson_reads_by_slug ON lesson_reads (slug, id);
