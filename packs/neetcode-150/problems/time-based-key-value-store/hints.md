## Hint 1

Each key needs more than one value. What would you keep for a key so that no earlier value is lost?

## Hint 2

Keep a list of `(timestamp, value)` for each key. Since the times given to `set` only grow, adding
at the end keeps the list sorted without any work.

## Hint 3

`get` wants the last entry whose time is at most `timestamp`. In a sorted list that is a binary
search, in O(log n).
