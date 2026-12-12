## Hint 1

Only the order of the distances matters, so you can compare `x² + y²` and skip the square root.

## Hint 2

Sorting by that value and taking the first `k` costs O(n log n). Could you avoid ordering the
points you will throw away?

## Hint 3

Keep a max-heap of at most `k` points. Whenever it grows past `k`, drop the farthest one.
