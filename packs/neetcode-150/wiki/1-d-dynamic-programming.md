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

Solve each smaller problem once and keep the answer. One number, a position or an amount, names a
smaller problem.

![The calls that plain recursion makes to count the ways to climb five stairs](visuals/repeated-calls.json)

## What does your problem ask?

- Pick items, but not two neighbours, or each one at most once: [Take or skip](wiki:take-or-skip)
- The fewest, or how many ways, to reach an amount or the end of a text:
  [Fill a table](wiki:fill-a-table)
- The longest or the best run you can pick in order: [Subsequences](wiki:subsequences)
- Text that reads the same both ways: [Palindromes](wiki:palindromes)

When it takes two numbers to name a smaller problem, such as a place in each of two texts, see
[2-D dynamic programming](wiki:2-d-dynamic-programming).

## Four steps, every time

1. Say in words what `best(i)` means.
2. Write how it follows from smaller `i`.
3. Give the answers that need no smaller ones: the base cases.
4. Keep the answers: cache the recursion, or fill a list in order.

Here they are for the stairs in the drawing:

```python example
from functools import cache


@cache  # 4. keep each answer
def ways(n: int) -> int:  # 1. the number of ways to climb n stairs
    if n <= 2:  # 3. one stair has 1 way, two stairs have 2
        return n
    return ways(n - 1) + ways(n - 2)  # 2. the last step is 1, or 2


ways(5)  # 8
```

## Cost

**Number of smaller problems × work for each.** With the answers kept, 30 stairs take about 30 calls
that do any work. Without, they take more than a million.

## Common mistakes

- Starting to write code before you can say step 1 in one sentence.
- Forgetting the smallest input: an empty text, an amount of 0.
- Caching a function whose answer also depends on something that is not one of its arguments.
