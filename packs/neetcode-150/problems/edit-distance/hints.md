## Hint 1

Compare the two words from the front. When the current characters are equal, nothing needs to be
done for them.

## Hint 2

When they differ, one edit is spent in one of three ways: add (advance only in `word2`), remove
(advance only in `word1`) or replace (advance in both).

## Hint 3

When one word runs out, the rest of the other one is all additions or all removals.

## Hint 4

The answer depends only on the two positions, so store it for each pair, or fill a table of prefix
lengths.
