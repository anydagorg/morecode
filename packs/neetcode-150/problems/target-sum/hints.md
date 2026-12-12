## Hint 1

Each number gives two branches. A recursion over the index and the current total tries them all,
which is `2ⁿ` leaves.

## Hint 2

Different sign choices often reach the same total after the same number of values. From there on
they behave identically.

## Hint 3

Cache on `(index, total)`, or sweep the list once while keeping a dictionary from each reachable
total to the number of ways to reach it.
