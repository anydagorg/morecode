## Hint 1

Sorting the numbers at every `findMedian` works, but repeats the work each time. The median only
depends on the numbers around the middle.

## Hint 2

Split the numbers into a lower half and an upper half. The median needs just the largest of the
lower half and the smallest of the upper one. Which structure gives those quickly?

## Hint 3

Use two heaps: a max-heap for the lower half and a min-heap for the upper (with `heapq`, a max-heap
holds the negated values). Keep their sizes within one of each other.
