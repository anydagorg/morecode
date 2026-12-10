## Hint 1

Counting the bits of each number separately takes O(n log n). The numbers are visited in order, so
can an earlier answer help with the current one?

## Hint 2

Dropping the lowest bit of `i` gives a smaller number, `i >> 1`, whose count you already know.

## Hint 3

The count for `i` is the count for `i >> 1`, plus 1 if `i` is odd.
