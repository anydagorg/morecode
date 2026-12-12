+++
title = "1-D dynamic programming"
topics = ["1-D Dynamic Programming"]
overview = "Each step builds on the last"
problems = [
  "climbing-stairs",
  "min-cost-climbing-stairs",
  "house-robber",
  "house-robber-ii",
  "coin-change",
  "partition-equal-subset-sum",
  "decode-ways",
  "maximum-product-subarray",
  "longest-increasing-subsequence",
  "word-break",
  "longest-palindromic-substring",
  "palindromic-substrings",
]
+++

Solve each smaller problem once and reuse it. One number (usually a position or an amount) names a
smaller problem.

## Signals

- "How many ways", "the fewest", "the most", "can it be done".
- A choice at each step, and the rest is the same question on less input.
- A plain recursion would answer the same question again and again.

## Method

1. Say in words what `best(i)` means.
2. Write how it follows from smaller `i`.
3. Give the base cases.
4. Memoise the recursion, or fill a list in order.

## Template

```python
from functools import cache


def fewest(amount: int, steps: list[int]) -> int:
    @cache
    def best(left: int) -> float:
        if left == 0:
            return 0
        return min((1 + best(left - s) for s in steps if s <= left), default=float("inf"))

    result = best(amount)
    return -1 if result == float("inf") else int(result)


def best_without_neighbours(values: list[int]) -> int:
    skip = take = 0  # the best up to two back, and one back
    for x in values:
        skip, take = take, max(take, skip + x)
    return take
```

To ask which totals can be reached using each item at most once, keep a set of totals and add each
item to the ones already there.

Palindromes are different: expand outwards from each of the 2n − 1 centres.

## Cost

**Number of states × work per state.** Often O(n) or O(n × choices), and O(n²) when each state
looks at all earlier ones. Space is O(n), or O(1) when only the last few states are used.

## Common mistakes

- A greedy choice where it fails (coins 1, 3, 4 for 6).
- A wrong value for "impossible": use infinity, not 0 or −1, inside the recurrence.
- Leaving the base case for the empty input out.
- Caching a function whose answer depends on something that is not an argument.
- For products, keeping only the maximum: a negative turns the minimum into the maximum.

When two numbers name a state, see [2-D dynamic programming](wiki:2-d-dynamic-programming).
