+++
title = "Take or skip"
topics = ["1-D Dynamic Programming"]
order = 1
problems = ["house-robber", "house-robber-ii", "partition-equal-subset-sum"]
+++

Go through the items once. For each there are two choices, take it or skip it. Work out both, and
keep the better one.

![The largest total without taking two neighbours](visuals/take-or-skip.json)

`best[i]` is the best total for the first items up to `i`. If you skip item `i`, nothing changes:
`best[i - 1]`. If you take it, its neighbour is out, so add it to `best[i - 2]`. No other case
exists, so the larger of the two is right.

## Use it when

- Each item is taken or left, and taking one rules out its neighbour.
- Each item can be used **at most once** to reach a total.

When items can be used again and again, [fill a table](wiki:fill-a-table) by amount. When you must
list every choice, and not only the best, use [backtracking](wiki:subsets).

## Template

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

`best_total` is the animation without its list: only the last two cells are ever read, so two
numbers are enough. In `reachable`, both choices live on: the old totals skip `x`, the new ones take
it.

The row of the animation:

```python example
best_total([6, 7, 6, 1, 2, 9])  # 21: 6 + 6 + 9
```

For houses in a **circle**, the first and the last are neighbours. Solve it twice, once without the
first and once without the last, and keep the better one.

## Cost

`best_total`: **O(n) time**, O(1) space. `reachable`: O(n × limit) time and O(limit) space, as there
are never more than `limit + 1` different totals.

## Common mistakes

- Always taking the largest value left. It fails in the animation: 17 instead of 21.
- Taking every second item. Sometimes it is best to skip two in a row, as 1 and 2 in the animation.
- With a list of totals in place of the set, filling it from small to large. A value is then used
  twice. Go from large to small.
