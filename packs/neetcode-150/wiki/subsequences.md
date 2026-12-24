+++
title = "Subsequences"
topics = ["1-D Dynamic Programming"]
order = 3
problems = [
  "longest-increasing-subsequence",
  "maximum-subarray",
  "maximum-product-subarray",
]
+++

Keep the order of the items, but leave some out. For each item, ask for the best run that **ends
there**: it goes on from the best earlier run it fits behind, or it starts a new one.

![The longest rising run that ends at each number](visuals/rising-run.json)

## Why "ends there" works

![A run that ends with 4 can take the 5, and one that ends with 8 can't](visuals/dp1-only-the-end.json)

You only need a run's last number, not all of it. So one cell for each number is enough: O(n) space.
Each cell looks at all the earlier ones: **O(n²) time**.

## The example in code

```python example
def longest_run(nums: list[int]) -> int:
    """How many numbers the longest rising run has."""
    best = []  # best[i]: the longest run that ends at nums[i]
    for x in nums:
        # the runs that x fits behind
        before = [b for y, b in zip(nums, best) if y < x]
        best.append(1 + max(before, default=0))
    return max(best)


longest_run([3, 8, 4, 1, 5, 2])  # 3: the run 3, 4, 5
```

## Use it when

- You pick items in their order, with gaps allowed.
- Neighbours in the pick must follow a rule, such as "each is larger than the last".
- Or the picked items must be **next to each other**, as in the best sum or product.

> **More detail.**
>
> When the items must be next to each other, only the item just before matters, and two numbers
> replace the table: O(n) time and O(1) space.
>
> When two texts are compared, two places name a smaller problem: see
> [2-D dynamic programming](wiki:2-d-dynamic-programming). For the longest *stretch* with a rule
> about what is in it, use a [variable window](wiki:variable-window).

## Template

`longest_rising` is a faster form of the animation: **O(n log n)**. `best_product` is for items next
to each other.

```python
from bisect import bisect_left


def longest_rising(nums: list[int]) -> int:
    """The length of the longest run in which every number is larger than the last."""
    ends = []  # ends[i]: the smallest number a run of i + 1 can end with
    for x in nums:
        i = bisect_left(ends, x)
        if i == len(ends):
            ends.append(x)  # longer than any run so far
        else:
            ends[i] = x  # a run as long, with a smaller end
    return len(ends)


def best_product(nums: list[int]) -> int:
    """The largest product of neighbours."""
    best = high = low = nums[0]  # high and low: of the products that end here
    for x in nums[1:]:
        ends = (x, high * x, low * x)  # start again, or go on
        high, low = max(ends), min(ends)
        best = max(best, high)
    return best
```

> **More detail.**
>
> A run with a smaller end is easier to go on from, so `longest_rising` keeps only the smallest end
> for each length. Those ends are sorted, so [binary search](wiki:find-a-boundary) finds the place
> of `x`.

## Common mistakes

![The last cell of the full table, beside the largest](visuals/dp1-last-cell.json)

- Always taking the next larger number. In the animation, 8 blocks 4 and 5.
- Reading the run itself from `ends`. Only its length is right: the numbers may be from different runs.
- Dropping the smallest product. A negative number turns it into the largest, so keep both.
