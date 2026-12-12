## Hint 1

Keeping the words in a set answers `search`, but `startsWith` would have to look at every word. Can
words with the same beginning share storage?

## Hint 2

Build a tree with one node per letter: each node maps a letter to the next node, and the path from
the root spells a prefix.

## Hint 3

Mark the nodes where an inserted word ends. `search` needs the path and the mark; `startsWith` needs
only the path.
