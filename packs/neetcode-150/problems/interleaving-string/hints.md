## Hint 1

First compare the lengths. If they fit, build `s3` from left to right: each of its characters has
to come from the front of what is left of `s1` or of `s2`.

## Hint 2

When both fronts match, taking one greedily can fail, so you have to try both. A recursion over
the positions in `s1` and `s2` does that.

## Hint 3

The position in `s3` is always `i + j`, so `(i, j)` describes the whole situation. There are only
`(m + 1)(n + 1)` such pairs.

## Hint 4

Fill a table of those pairs: `(i, j)` is reachable from `(i - 1, j)` or from `(i, j - 1)` if the
matching character agrees with `s3`.
