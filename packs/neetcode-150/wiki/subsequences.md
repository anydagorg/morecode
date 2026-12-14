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

"Ends there" is what makes it work. To know whether 5 can join a run, you only need the run's last
number, not all of it.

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

- You pick items in their order, with gaps allowed, and neighbours in the pick must follow a rule.
- The picked items must be **next to each other**, as in the best sum or product. Then only the item
  just before matters, and two numbers replace the table.

When two texts are compared, two places name a smaller problem: see
[2-D dynamic programming](wiki:2-d-dynamic-programming). For the longest *stretch* with a rule about
what is in it, use a [variable window](wiki:variable-window).

## Template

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

`longest_rising` is a faster form of the animation. A run with a smaller end is easier to go on
from, so keep only the smallest end for each length. Those ends are sorted, so
[binary search](wiki:find-a-boundary) finds the place of `x`.

## Cost

The table in the animation looks at all earlier items for each: **O(n²) time**, O(n) space. With the
sorted ends it is **O(n log n)**. For neighbours only, O(n) time and O(1) space.

## Common mistakes

- Returning the last cell. The best run can end anywhere: take the largest cell.
- Always taking the next larger number. In the animation, 8 blocks 4 and 5.
- Reading the run itself from `ends`. Its length is right, but its numbers may come from different
  runs.
- Keeping only the largest product. A negative number turns the smallest into the largest, so keep
  both.
