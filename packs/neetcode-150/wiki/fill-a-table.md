+++
title = "Fill a table"
topics = ["1-D Dynamic Programming"]
order = 2
problems = [
  "climbing-stairs",
  "min-cost-climbing-stairs",
  "coin-change",
  "decode-ways",
  "word-break",
]
+++

Work out the answer for 0, then 1, then 2. Each cell looks back at cells that are already full.

![Filling a table with the fewest coins for each amount from 0 to 6](visuals/fewest-coins.json)

## Why the last choice is enough

![Two ways to make 6 with a 3 as the last coin, of which only the one with the best rest can win](visuals/dp1-best-rest.json)

Every way to make 6 ends with **some** coin, and the best way has the best rest before it. So try each
last coin. The cost is **cells × choices per cell**: here O(amount × coins) time and O(amount) space.

> **More detail.**
>
> When a cell only looks back a fixed number of cells, as with stairs, keep those few and the space
> is O(1).

## The example in code

```python example
from math import inf


def fewest_coins(amount: int, coins: list[int]) -> int:
    """The fewest coins that make `amount`, or inf if none do."""
    best = [0] + [inf] * amount  # best[a]: the fewest that make a
    for a in range(1, amount + 1):
        for coin in coins:  # try each as the last one
            if coin <= a:
                best[a] = min(best[a], best[a - coin] + 1)
    return best[amount]


fewest_coins(6, [1, 3, 4])  # 2: 3 + 3
```

## Use it when

- The question asks for the fewest, the most, how many ways, or whether it can be done.
- The last choice leaves the same question with a smaller amount, or a shorter text.
- A choice can be used again.

> **More detail.**
>
> If each item counts only once, see [Take or skip](wiki:take-or-skip).

## Template

The shape is always the same. What changes is how a cell joins what it looks back at: `min` for the
fewest, `sum` for how many ways, `any` for whether it can be done.

```python
def count_ways(total: int, steps: list[int]) -> int:
    """The ways to add up to `total`; 1 + 2 and 2 + 1 are two of them."""
    ways = [1] + [0] * total  # one way to reach 0: take no step
    for i in range(1, total + 1):
        ways[i] = sum(ways[i - step] for step in steps if step <= i)
    return ways[total]


def can_split(text: str, words: list[str]) -> bool:
    """Whether `text` is made of `words`, each used as often as you like."""
    can = [True] + [False] * len(text)  # can[i]: the first i letters
    for i in range(1, len(text) + 1):
        can[i] = any(text[:i].endswith(word) and can[i - len(word)] for word in words)
    return can[len(text)]
```

## Common mistakes

![Counting the ways to climb five stairs from a first cell of 0, and from one of 1](visuals/dp1-first-cell.json)

- Always taking the biggest coin. For 6 that is 4 + 1 + 1, three coins, but 3 + 3 is two.
- Using 0 or −1 for "impossible" inside the table. Use infinity, and change it at the end.
- A table of `n` cells. With the one for 0 it needs `n + 1`.
