+++
title = "2-D dynamic programming"
topics = ["2-D Dynamic Programming"]
overview = "Fill a table, read the corner"
problems = [
  "unique-paths",
  "longest-common-subsequence",
  "best-time-to-buy-and-sell-stock-with-cooldown",
  "coin-change-ii",
  "target-sum",
  "interleaving-string",
  "edit-distance",
  "longest-increasing-path-in-a-matrix",
  "distinct-subsequences",
  "burst-balloons",
  "regular-expression-matching",
]
+++

Solve each smaller problem once and keep the answer, as in
[1-D dynamic programming](wiki:1-d-dynamic-programming). Now it takes two numbers to name a smaller
problem, so the answers fill a table.

## What does your problem ask?

![What the two numbers are in a grid, two texts, a knapsack and a range](visuals/dp2-which-table.json)

- Ways through a grid, or the best path in it: [Grid paths](wiki:grid-paths)
- A few states to move between from day to day: [Grid paths](wiki:grid-paths) too
- To compare, match or mix two texts: [Two strings](wiki:two-strings)
- To reach an amount with a list of items: [Knapsack](wiki:knapsack)
- The best order to take a row apart or join it: [Ranges](wiki:2-d-dynamic-programming-ranges)

## Find the two numbers

Stop in the middle of the problem and ask: what must I know to go on from here? How you got there
does not matter. In code, the two numbers are the two arguments.

Can some of the items fill a knapsack to the top?

```python example
from functools import cache


def can_fill(sizes: list[int], total: int) -> bool:
    @cache  # each pair of numbers is worked out once
    def can(i: int, left: int) -> bool:
        """With the items from `i` on, and this much left."""
        if left == 0:
            return True
        if left < 0 or i == len(sizes):
            return False
        # skip it, or take it
        return can(i + 1, left) or can(i + 1, left - sizes[i])

    return can(0, total)


can_fill([3, 5, 6], 9)  # True: 3 + 6
can_fill([3, 5, 6], 10)  # False
```

> **More detail.**
>
> For two texts, the two numbers are a place in each. For a knapsack, they are the item you have come
> to and the amount that is left.
>
> Say in one sentence what a cell holds: "`best[i][j]` is the longest common part of the first `i`
> and the first `j` letters". If you can't say it, the two numbers are not the right ones yet.

## Fill it in the right order

![Which cells a cell reads, in each kind of table](visuals/where-cells-look.json)

The time is **cells × work for each cell**: O(n × m) for most tables, O(n³) for ranges.

> **More detail.**
>
> When a cell only reads the row above and its own, one row is enough, and the space drops to O(m).
>
> When the order is hard to see, write the recursion and put `@cache` on it: it finds an order by
> itself.

## Common mistakes

- `[[0] * m] * n` is one row `n` times. Write `[[0] * m for _ in range(n)]`.
- No row and column for "nothing yet". An empty text or an amount of 0 needs a cell too.
- Filling a cell before those it reads.

> **More detail.**
>
> With `[[0] * m] * n`, a change in one row shows in all of them.
