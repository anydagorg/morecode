## Hint 1

Choosing which balloon to pop first splits nothing: the two sides can still become neighbours.
Look at the order from the other end.

## Hint 2

Pick the balloon of a range that is popped **last**. Until then it stands as a wall, so the part
on its left and the part on its right never affect each other.

## Hint 3

Add a `1` at both ends of the list. For the balloons strictly between positions `i` and `j`, a
last balloon `k` earns `values[i] * values[k] * values[j]`, plus the best of `(i, k)` and
`(k, j)`.

## Hint 4

Compute every pair `(i, j)` once, shortest ranges first, or with a memoised recursion.
