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

## Why one number is enough

![Two paths that meet in a cell and have the same ways on](visuals/dp2-paths-meet.json)

It does not matter how a path came to a cell, only that it did. Each cell looks at a fixed number of
neighbours, however many paths there are: **O(rows × cols) time**. The space is the table.

## The example in code

One row is enough here. Before a cell is changed, it still holds the number of the cell above it.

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

> **More detail.**
>
> One row is enough when you only look up and to the left.

## Use it when

- You move through a grid and can't come back: only right or down, or only upwards.
- You want how many paths, the cheapest one, or the longest one.
- The grid is hidden: one side is the days, the other a few **states**, such as "I hold a share".

> **More detail.**
>
> If you can walk in circles, no order has every neighbour ready. For the fewest steps, search
> [breadth-first](wiki:fewest-steps) instead.

## Template

`longest_climb` fills the cells from low to high. `best_trades` is a grid of three rows, the states,
and a column for each day.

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

> **More detail.**
>
> `longest_climb` does not go row by row: any order will do that has the cells you read ready. Sorting
> the cells first adds a factor log n to the time.
>
> For a problem like `best_trades`, draw the states with an arrow for each move you may make. Each
> arrow becomes a term in the code.

## Common mistakes

![A first row filled with 1 behind a wall, beside one that is 0 there](visuals/dp2-behind-a-wall.json)

- Updating the states one by one. All need the values of the day before: assign them in one line.
- Starting "I hold a share" at 0. You can't hold one before you buy: use minus infinity.
- Taking the last cell when a path may end anywhere. Then the answer is the largest cell.

> **More detail.**
>
> The first column has the same trap as the first row: below a wall there are 0 paths.
