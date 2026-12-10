## Hint 1

A scan is O(n). The list is still nearly sorted, so think of binary search: what goes wrong with
the usual one here?

## Hint 2

Cut the current range at its middle. At least one of the two halves is in increasing order, and
comparing the first element with the middle one tells you which.

## Hint 3

For the ordered half, its two ends tell you whether `target` can be inside it. If it can, search
there; if not, search the other half.
