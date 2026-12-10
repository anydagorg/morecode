## Hint 1

Searching the grid once for each word repeats a lot of work. Many words start with the same
letters: can one walk through the grid look for all of them at once?

## Hint 2

Put every word into a trie. Then start a depth-first search at each cell, moving down the trie as
you move across the grid, and give up on a path as soon as the trie has no child for the next
letter.

## Hint 3

Mark the node where a word ends with the word itself, so you can report it at once, and remove the
mark so it is not reported twice. Removing trie branches that have nothing left to find makes the
search much faster.
