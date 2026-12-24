+++
title = "Knapsack"
topics = ["2-D Dynamic Programming"]
order = 3
problems = ["coin-change-ii", "partition-equal-subset-sum", "target-sum"]
+++

You have some items and an amount to reach. Let the items in one at a time, and count the ways to
reach every amount up to it.

![The ways to pay each amount, with one more kind of coin in each row](visuals/ways-to-pay.json)

## Why no way counts twice

![The ways to pay 6 without a coin of 4, and with one](visuals/dp2-with-or-without.json)

Every way either uses the new coin or does not. Both numbers are known: the ways without it, and
those of a smaller amount. One addition for each cell: **O(items × amount) time**.

> **More detail.**
>
> The space is O(amount), with one row. The amount is a number, not a length: twice as large means
> twice as slow.

## Use it when

- You choose items so that their sizes add up to an amount, or stay below a limit.
- You want how many ways, whether it can be done, or the best value.
- The **order** of the items does not count.

> **More detail.**
>
> When the order counts, [fill a table](wiki:fill-a-table) by amount alone.
>
> The amount must be small enough to have a column for each value. For huge amounts and few items, try
> every choice with [backtracking](wiki:subsets).

## Template

One row is enough. The loop's direction then decides how often an item can be used:

![One item of size 3: upwards it is used again, downwards only once](visuals/once-or-again.json)

```python
def ways_with_reuse(sizes: list[int], total: int) -> int:
    """Each size as often as you like."""
    ways = [1] + [0] * total
    for size in sizes:
        for amount in range(size, total + 1):  # up: reads this item's row
            ways[amount] += ways[amount - size]
    return ways[total]


def ways_once(sizes: list[int], total: int) -> int:
    """Each item at most once."""
    ways = [1] + [0] * total
    for size in sizes:
        for amount in range(total, size - 1, -1):  # down: reads the row above
            ways[amount] += ways[amount - size]
    return ways[total]
```

With the coins of the first animation:

```python example
ways_with_reuse([2, 3, 4], 6)  # 3: 2 + 4, 3 + 3, 2 + 2 + 2
ways_once([2, 3, 4], 6)  # 1: only 2 + 4
```

> **More detail.**
>
> For the best value in place of the number of ways, start with zeros and keep
> `max(best[amount], best[amount - size] + value)`.
>
> Some problems hide the amount. With a plus or a minus before every number, the plus ones must add up
> to `(sum + target) / 2`: that is `ways_once`.

## Common mistakes

![The ways counted with the amounts outside, and with the coins outside](visuals/dp2-loops-swapped.json)

- Going upwards when each item counts once. The item then joins a sum it is already in.
- Starting `ways[0]` at 0. There is **one** way to make nothing.
- Forgetting that a half sum may not exist: an odd sum, or a target out of reach, gives 0.
