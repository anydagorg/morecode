-- Version 4: how long an accepted Submit took, from the workspace timer. Every other submission
-- (a Run, or a Submit that was not accepted) keeps NULL: it has no solve time.
ALTER TABLE submissions ADD COLUMN solve_time_seconds INTEGER CHECK (solve_time_seconds >= 0);
