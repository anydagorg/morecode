## Hint 1

Sorting makes runs easy to see, but costs O(n log n). Which structure tells you in O(1) whether
`x + 1` is present?

## Hint 2

Put the values in a set. Counting upwards from every value works, but walks the same run many
times.

## Hint 3

Only count from the start of a run: a value `x` starts one exactly when `x - 1` is not in the
set. Every value is then visited a constant number of times.
