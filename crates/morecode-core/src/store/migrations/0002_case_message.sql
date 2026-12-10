-- Version 2: why a case did not pass, as the judge said it (a traceback, a checker's reason, a
-- limit). NULL for a case that passed, and for every case recorded before this version.

ALTER TABLE submission_cases ADD COLUMN message TEXT;
