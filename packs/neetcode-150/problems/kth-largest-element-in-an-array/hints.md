## Hint 1

Sorting answers it in O(n log n). But you only care about the `k` largest values.

## Hint 2

Keep just those `k` values while reading the list. Which of them do you need to find quickly, to
decide whether a newcomer belongs?

## Hint 3

A min-heap of size `k`: its top is the smallest of the `k` largest, which after the last element is
the answer.
