## Hint 1

Multiplying every run takes O(n²). What do you need to know about the runs ending at one position
to handle the next?

## Hint 2

The largest product alone is not enough: a negative number turns the smallest product into the
largest.

## Hint 3

Keep both the largest and the smallest product of a run ending here. With a new value `x`, each one
comes from `x` alone, `x` times the old largest, or `x` times the old smallest.
