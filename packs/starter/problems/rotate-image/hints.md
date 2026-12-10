## Hint 1

With a second matrix this is easy. To work in place, watch where each value moves: four positions swap places in a cycle.

## Hint 2

There is a two-step recipe: reverse the order of the rows, then transpose (swap rows and columns).

## Hint 3

To transpose in place, swap `matrix[r][c]` with `matrix[c][r]` only for `c > r`, or each pair is swapped twice.
