## Recursion

Try each coin as the next one paid, and solve what is left. Keep the best of those choices.

```python
class Solution:
    def coinChange(self, coins: list[int], amount: int) -> int:
        def fewest(left: int) -> float:
            if left == 0:
                return 0
            return min(
                (1 + fewest(left - c) for c in coins if c <= left), default=float("inf")
            )

        best = fewest(amount)
        return -1 if best == float("inf") else int(best)
```

- Time: exponential, up to O(nᵃ) for `n` coins and amount `a`
- Space: O(a)

## Breadth-first search

Treat each total as a node, with an edge for every coin. The first time the search reaches
`amount`, it has used the fewest coins.

```python
class Solution:
    def coinChange(self, coins: list[int], amount: int) -> int:
        seen = {0}
        layer = [0]
        used = 0
        while layer:
            if amount in seen:
                return used
            used += 1
            following = []
            for total in layer:
                for c in coins:
                    if total + c <= amount and total + c not in seen:
                        seen.add(total + c)
                        following.append(total + c)
            layer = following
        return -1
```

- Time: O(n · a)
- Space: O(a)

## Bottom-up dynamic programming

Build the fewest coins for every total from the smaller totals. Adding the coins one at a time
lets each be used as often as needed.

```python
class Solution:
    def coinChange(self, coins: list[int], amount: int) -> int:
        unpaid = amount + 1
        fewest = [0] + [unpaid] * amount
        for coin in coins:
            for total in range(coin, amount + 1):
                fewest[total] = min(fewest[total], fewest[total - coin] + 1)
        return fewest[amount] if fewest[amount] != unpaid else -1
```

- Time: O(n · a)
- Space: O(a)
