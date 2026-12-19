-- Version 10: a card session of one lesson part of a deck (P5). `part` is the wiki page's slug its
-- cards come from; NULL for a session of a whole deck or of a whole section, which has no deck to
-- have a part of. A column added at the end keeps every row, its id and the tables' order.
ALTER TABLE card_sessions ADD COLUMN part TEXT CHECK (part IS NULL OR topic IS NOT NULL);
