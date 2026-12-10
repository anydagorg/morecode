## Hint 1

Every cell could be the start of the path. From there, which cells can hold the second letter, and
the third?

## Hint 2

Use depth-first search with the position in `word` as part of the state, and stop a branch as soon
as the letter does not match.

## Hint 3

Mark a cell while it is on the current path and unmark it when you step back, so other paths can use
it. Counting the letters first can rule out some words without any search.
