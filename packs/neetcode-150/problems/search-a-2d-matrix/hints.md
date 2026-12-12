## Hint 1

Checking every cell costs O(m * n). Each row covers a range from its first value to its last, and
those ranges never overlap. How can that help?

## Hint 2

Binary search over the rows to find the only one whose range can contain `target`, then binary
search inside that row.

## Hint 3

You can also do it in one search: written row after row, the grid is one sorted list of `m * n`
values, and position `i` is cell `matrix[i // n][i % n]`.
