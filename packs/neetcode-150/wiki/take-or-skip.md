+++
title = "Take or skip"
topics = ["1-D Dynamic Programming"]
order = 1
problems = ["house-robber", "house-robber-ii", "partition-equal-subset-sum"]
+++

Go through the items once. For each there are two choices, take it or skip it. Work out both, and
keep the better one.

![The largest total without taking two neighbours](visuals/take-or-skip.json)

## Why two choices are enough

![The last value is skipped or taken, and a shorter row is left each time](visuals/dp1-last-value.json)

No other case exists, so the larger of the two is right. Each item costs one comparison: **O(n)
time**. Only the last two answers are ever read, so the space is **O(1)**.

> **More detail.**
>
> `best[i]` is the best total for the first items up to `i`. If you skip item `i`, nothing changes:
> `best[i - 1]`. If you take it, its neighbour is out, so add it to `best[i - 2]`.

## Use it when

- Each item is taken or left, and taking one rules out its neighbour.
- Each item can be used **at most once** to reach a total.
- The row is a **circle**: solve it without the first, then without the last, and keep the better one.

> **More detail.**
>
> In a circle of houses, the first and the last are neighbours. That is why one of them is left out
> each time.
>
> When items can be used again and again, [fill a table](wiki:fill-a-table) by amount. When you must
> list every choice, and not only the best, use [backtracking](wiki:subsets).

## Template

`best_total` is the animation with two numbers in place of its list. `reachable` is for a total to
reach.

```python
def best_total(values: list[int]) -> int:
    """The largest total without two neighbours."""
    skip = take = 0  # the best up to two back, and up to one back
    for x in values:
        skip, take = take, max(take, skip + x)
    return take


def reachable(values: list[int], limit: int) -> set[int]:
    """Every total up to `limit`, with each value used at most once."""
    totals = {0}  # take nothing
    for x in values:
        totals |= {total + x for total in totals if total + x <= limit}
    return totals
```

The row of the animation:

```python example
best_total([6, 7, 6, 1, 2, 9])  # 21: 6 + 6 + 9
```

> **More detail.**
>
> In `reachable`, both choices live on: the old totals skip `x`, the new ones take it. It takes
> O(n × limit) time and O(limit) space, as there are never more than `limit + 1` different totals.

## Common mistakes

![Taking the largest value left, beside the best total](visuals/dp1-largest-first.json)

- Taking every second item. Sometimes it is best to skip two in a row, as 1 and 2 here.
- A list of totals in place of the set, filled from small to large. A value is then used twice.

> **More detail.**
>
> With a list of totals, go from large to small. Then no total that already has `x` in it is read
> again for `x`.
