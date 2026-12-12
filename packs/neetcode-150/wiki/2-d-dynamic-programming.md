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

[Dynamic programming](wiki:1-d-dynamic-programming) where a smaller problem needs two numbers to
name it: two positions, a position and an amount, a position and a mode, or the ends of a range.

## Signals

- **Two sequences:** matching, editing, interleaving. State: a position in each.
- **Items and a budget** (knapsack): state: which item, how much left.
- **Modes**, such as holding or not holding: state: day and mode.
- **Grids:** state: the cell.
- **Ranges:** the best way to handle `nums[i..j]`, often by choosing what happens **last** in it.

## Template

```python
def common_subsequence(a: str, b: str) -> int:
    row = [0] * (len(b) + 1)
    for x in a:
        diagonal = 0  # the cell above and to the left
        for j, y in enumerate(b, 1):
            above = row[j]
            row[j] = diagonal + 1 if x == y else max(above, row[j - 1])
            diagonal = above
    return row[-1]


def ways_to_make(amount: int, coins: list[int]) -> int:
    ways = [1] + [0] * amount
    for coin in coins:  # coins outside: each combination counted once
        for total in range(coin, amount + 1):
            ways[total] += ways[total - coin]
    return ways[amount]
```

The second goes **upwards**, so a coin can be used again. To use each item at most once, loop the
totals downwards.

## Cost

**States × work per state**: typically O(n × m) time. A table can often shrink to one or two rows,
giving O(m) space. Range problems are usually O(n³).

## Common mistakes

- `[[0] * m] * n`, which repeats one row. Use `[[0] * m for _ in range(n)]`.
- No extra row and column for the empty prefix.
- Filling cells before the ones they read. A memoised recursion avoids having to order them.
- Swapping the two loops of a counting knapsack, which counts orders instead of combinations.
