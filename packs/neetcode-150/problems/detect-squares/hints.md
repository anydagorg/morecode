## Hint 1

Trying every three points is far too slow. Once the query point and one other corner are chosen,
how much freedom is left for the rest of the square?

## Hint 2

Choose the corner diagonally opposite the query. It must be as far away horizontally as vertically,
and not at distance zero.

## Hint 3

A diagonal fixes the other two corners: `[x, qy]` and `[qx, y]`. Keep a count of every point, and
multiply the counts of those two.
