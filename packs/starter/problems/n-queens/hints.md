## Hint 1

Two queens can never share a row, so place exactly one per row. What choice is left for each row?

## Hint 2

Backtrack row by row: try every column, keep those that are not attacked, recurse, then undo.

## Hint 3

Record the attacked columns and diagonals in sets. Squares on one diagonal share `row + col`; on the other, `row - col`.

## Hint 4

When a queen is placed in the last row, copy the board into the answer; the board itself keeps changing.
