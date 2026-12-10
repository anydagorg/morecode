## Hint 1

Values only go up along a walk, so it can never return to a cell. No visited set is needed.

## Hint 2

Ask for the longest walk that starts at a given cell. It is one more than the best among its
larger neighbours.

## Hint 3

That answer does not depend on how you arrived at the cell, so compute it once per cell and
remember it. The result is the maximum over all cells.
