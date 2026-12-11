## Hint 1

Reading every element finds the minimum in O(n). The O(log n) target means each look must discard
about half of what is left. Which search does that?

## Hint 2

A rotated list is two increasing pieces, and every value of the first is larger than every value
of the second. The minimum is where the second piece starts.

## Hint 3

Binary search for that point by comparing the middle element with the last one of the current
range. If the middle is larger, the minimum is to its right; otherwise it is the middle or to its
left.
