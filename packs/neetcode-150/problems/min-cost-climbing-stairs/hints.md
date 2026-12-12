## Hint 1

You always arrive at a position from one step below or two steps below. Trying every route takes
exponential time. What work is being repeated?

## Hint 2

Let `best[i]` be the least you pay to stand on step `i`. It depends only on `best[i - 1]` and
`best[i - 2]`, and both starting steps cost 0.

## Hint 3

Since only the last two values are needed, two variables replace the whole table.
