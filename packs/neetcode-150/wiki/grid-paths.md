+++
title = "Grid paths"
topics = ["2-D Dynamic Programming"]
order = 1
problems = [
  "unique-paths",
  "best-time-to-buy-and-sell-stock-with-cooldown",
  "longest-increasing-path-in-a-matrix",
]
+++

A path reaches a cell from one of its neighbours. So once you know the answer for those neighbours,
you know it for the cell.

![Counting the paths through a grid with two walls](visuals/paths-with-walls.json)

It does not matter how a path came to the cell above, only that it did. That is why one number for
each cell is enough, however many paths there are.

## The example in code

One row is enough. Before a cell is changed, it still holds the number of the cell above it.

```python example
def count_paths(grid: list[str]) -> int:
    """The paths to the last corner, right or down. `#` is a wall."""
    paths = [1] + [0] * (len(grid[0]) - 1)
    for row in grid:
        for c, cell in enumerate(row):
            if cell == "#":
                paths[c] = 0  # no path goes through here
            elif c > 0:
                paths[c] += paths[c - 1]  # from above, and from the left
    return paths[-1]


count_paths(["..#.", "....", ".#.."])  # 4
```

## Use it when

- You move through a grid and can't come back: only right or down, or only upwards.
- You want how many paths, the cheapest one, or the longest one.
- The grid is hidden: one side is the days, the other a few **states**, such as "I hold a share".

If you can walk in circles, no order has every neighbour ready. For the fewest steps, search
[breadth-first](wiki:fewest-steps) instead.

## Template

```python
from math import inf


def longest_climb(heights: list[list[int]]) -> int:
    """The most cells on a path that goes up at every step, in any direction."""
    rows, cols = len(heights), len(heights[0])
    cells = [(heights[r][c], r, c) for r in range(rows) for c in range(cols)]
    best = [[1] * cols for _ in range(rows)]
    for height, r, c in sorted(cells):  # the lower ones are ready first
        for r2, c2 in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
            if 0 <= r2 < rows and 0 <= c2 < cols and heights[r2][c2] < height:
                best[r][c] = max(best[r][c], best[r2][c2] + 1)
    return max(map(max, best))


def best_trades(prices: list[int]) -> int:
    """The most you can earn when the day after a sale is a day of rest."""
    hold, sold, free = -inf, -inf, 0  # the best so far in each state
    for price in prices:
        hold, sold, free = max(hold, free - price), hold + price, max(free, sold)
    return max(sold, free)
```

`longest_climb` fills the cells from low to high, not row by row: any order will do that has the
cells you read ready. `best_trades` is a grid of three rows and a column for each day.

Draw the states with an arrow for each move you may make, and each arrow becomes a term in the code.

## Cost

**O(rows × cols) time**, as each cell looks at a fixed number of neighbours. Sorting the cells first
adds a factor log n. The space is the table, or one row when you only look up and to the left.

## Common mistakes

- Filling the first row and column with 1 without looking. Behind a wall there are 0 paths, as in
  the animation.
- Updating the states one by one. They all need the values of the day before, so assign them in one
  line.
- Starting "I hold a share" at 0. You can't hold one before you buy: use minus infinity.
- Taking the last cell when a path may end anywhere. Then the answer is the largest cell.
