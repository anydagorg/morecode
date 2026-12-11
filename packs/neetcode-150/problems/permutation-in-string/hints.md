## Hint 1

Two strings are rearrangements of each other exactly when every letter occurs the same number of
times in both. Sorting is not needed to compare them.

## Hint 2

Any match is a substring of `s2` as long as `s1`. Slide a window of that length over `s2` and
compare letter counts.

## Hint 3

Do not recount each window. When it moves one step, one letter enters and one leaves: update those
two counts, then compare the 26 counts with those of `s1`.
