## Hint 1

Write a helper that returns the sum of the squares of a number's digits, then simply apply it
repeatedly. When can you stop?

## Hint 2

You stop at `1`, or when a number comes back that you have seen before: from there on the sequence
only repeats. A set remembers the numbers.

## Hint 3

To use constant memory, treat the sequence like a linked list and look for the cycle with a slow
and a fast pointer.
