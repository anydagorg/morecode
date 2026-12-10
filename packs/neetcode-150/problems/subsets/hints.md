## Hint 1

Look at the subsets of a one-value list, then of a two-value list. What does adding one value do to
the collection you already had?

## Hint 2

Every subset is the result of one yes-or-no decision per value: take it or leave it. That makes
`2^n` subsets in total.

## Hint 3

Recurse on an index. Add `nums[i]` and recurse on `i + 1`, then remove it and recurse again. When
the index reaches the end, save a copy of what you have chosen.
