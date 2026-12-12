## Hint 1

Think of building a combination one number at a time, as a tree of choices. When can you stop
following a branch?

## Hint 2

To avoid building the same combination in two orders, only allow the next number to be the current
one or one that comes after it in the list.

## Hint 3

Backtrack with the amount still missing. At 0 you have a combination. If the candidates are sorted,
you can stop the loop as soon as one is larger than what is missing.
