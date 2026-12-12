## Hint 1

Taking the largest coin first can miss the best answer. Think about every coin that could be the
last one paid.

## Hint 2

If the last coin is `c`, the rest is the cheapest way to pay `amount - c`. So the answer is one
more than the best of those smaller amounts.

## Hint 3

Compute the fewest coins for every total from `0` up to `amount`, once each, and mark the totals
that cannot be paid.
