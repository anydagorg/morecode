-- Version 7: the attempts at a quiz (S8). One row for each quiz taken to the end; the best score is
-- worked out from them and never stored. `quiz` is the quiz's slug and names no table: a quiz that
-- leaves every pack keeps its attempts, and has its best score again if it comes back. A quiz has
-- nothing to do with a topic's state or the review queue.
CREATE TABLE quiz_attempts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    quiz       TEXT    NOT NULL,
    answers    TEXT    NOT NULL CHECK (json_valid(answers) AND json_type(answers) = 'array'),   -- the choice picked for each question, from 0
    score      INTEGER NOT NULL CHECK (score >= 0 AND score <= questions),   -- how many were right
    questions  INTEGER NOT NULL CHECK (questions > 0),   -- how many the quiz had then
    taken_at   INTEGER NOT NULL
);
CREATE INDEX quiz_attempts_by_quiz ON quiz_attempts (quiz, id);
