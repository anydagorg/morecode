## Recursion

Take the coins in order. With coin `i` and `left` still to pay, either spend one more of that coin
or never use it again. Because the coins are only visited forwards, each combination is counted
once.

```python
class Solution:
    def change(self, amount: int, coins: list[int]) -> int:
        def dfs(i: int, left: int) -> int:
            if left == 0:
                return 1
            if i == len(coins):
                return 0
            ways = dfs(i + 1, left)
            if left >= coins[i]:
                ways += dfs(i, left - coins[i])
            return ways

        return dfs(0, amount)
```

- Time: exponential in the number of coins used
- Space: O(n + amount) for the call stack

## Dynamic programming

Let `ways[i][a]` count the payments of `a` that use only the first `i` coins. It is the count
without coin `i`, plus the count of payments of `a - coin` that may still use coin `i`.

```python
class Solution:
    def change(self, amount: int, coins: list[int]) -> int:
        ways = [[0] * (amount + 1) for _ in range(len(coins) + 1)]
        ways[0][0] = 1
        for i, coin in enumerate(coins, 1):
            for a in range(amount + 1):
                ways[i][a] = ways[i - 1][a]
                if a >= coin:
                    ways[i][a] += ways[i][a - coin]
        return ways[len(coins)][amount]
```

- Time: O(n · amount)
- Space: O(n · amount)

## One list

Each row starts as a copy of the row above, so it can be updated in place. Looping over the coins
on the outside is what keeps this a count of combinations: with the loops swapped, `1 + 3` and
`3 + 1` would both be counted.

```python
class Solution:
    def change(self, amount: int, coins: list[int]) -> int:
        ways = [1] + [0] * amount
        for coin in coins:
            for a in range(coin, amount + 1):
                ways[a] += ways[a - coin]
        return ways[amount]
```

- Time: O(n · amount)
- Space: O(amount)
