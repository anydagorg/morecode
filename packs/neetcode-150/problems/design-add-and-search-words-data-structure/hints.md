## Hint 1

Comparing the searched word with every word added works, but gets slower as the dictionary grows.
Which structure shares the common beginnings of words?

## Hint 2

Store the words in a trie. For an ordinary letter, `search` follows one child.

## Hint 3

For a dot, try every child with the rest of the word, and succeed if any of them does. A recursive
function of the node and the position in the word does it.
