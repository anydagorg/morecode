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

The same idea as [1-D dynamic programming](wiki:1-d-dynamic-programming): solve each smaller problem
once and keep the answer. Only now it takes two numbers to name a smaller problem, so the answers
fill a table.

![Which cells a cell reads, in each kind of table](visuals/where-cells-look.json)

## What does your problem ask?

- Ways through a grid, or a best path in it, or a few states to move between from day to day: [Grid
  paths](wiki:grid-paths)
- To compare, match or mix two texts: [Two strings](wiki:two-strings)
- To reach an amount with a list of items: [Knapsack](wiki:knapsack)
- The best order in which to take a row apart or join it:
  [Ranges](wiki:2-d-dynamic-programming-ranges)

## Find the two numbers

Stop in the middle of the problem and ask: what must I know to go on from here? Not how you got
there, only where you are. For two texts that is a place in each. For a knapsack it is the item you
have come to and the amount that is left.

Then say in one sentence what a cell holds: "`best[i][j]` is the longest common part of the first
`i` and the first `j` letters". If you can't say it, the two numbers are not the right ones yet.

## Cost

**Cells × work for each cell.** Most tables take O(n × m) time, and those of ranges O(n³). When a
cell only reads the row above and its own, one row is enough, and the space drops to O(m).

## Common mistakes

- `[[0] * m] * n` is the same row `n` times: a change in one shows in all. Write
  `[[0] * m for _ in range(n)]`.
- No row and column for "nothing yet". An empty text or an amount of 0 needs a cell too.
- Filling a cell before those it reads. When the order is hard to see, write the recursion and put
  `@cache` on it: it finds an order by itself.
