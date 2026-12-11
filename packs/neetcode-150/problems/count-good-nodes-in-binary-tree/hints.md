## Hint 1

Walking back up to the root from every node repeats the same work again and again.

## Hint 2

Whether a node is good depends on only one fact about the path above it: the largest value there.

## Hint 3

Traverse from the root and pass the maximum so far down to each child. A node counts when its value
is at least that maximum.
