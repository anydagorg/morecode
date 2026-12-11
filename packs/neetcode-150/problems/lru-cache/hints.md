## Hint 1

A dictionary finds a value by its key at once. What it does not tell you directly is which key has
been idle the longest.

## Hint 2

Keep the keys in order of last use. Using a key moves it to the newest end; the key to remove is at
the oldest end.

## Hint 3

A doubly linked list lets you unlink a node and add it at the end in O(1), if you can get to the
node: store each key's node in the dictionary.

## Hint 4

Two dummy nodes, one at each end of the list, remove every special case for an empty list. Keep the
key in the node too, so that removing the oldest node also removes it from the dictionary.
