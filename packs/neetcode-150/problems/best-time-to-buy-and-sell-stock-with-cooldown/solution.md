## Recursion

On each day, either do nothing, or trade: buy if you hold nothing, sell if you hold a share. A
sale jumps two days ahead, which takes care of the rest day.

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        def dfs(i: int, holding: bool) -> int:
            if i >= len(prices):
                return 0
            wait = dfs(i + 1, holding)
            if holding:
                return max(wait, prices[i] + dfs(i + 2, False))
            return max(wait, dfs(i + 1, True) - prices[i])

        return dfs(0, False)
```

- Time: O(2ⁿ)
- Space: O(n)

## Dynamic programming

The recursion only ever sees `2n` different pairs `(i, holding)`, so compute each once, from the
last day to the first. `buy[i]` is the best profit from day `i` on with no share, and `sell[i]` the
best with one. The two extra zeros at the end stand for days past the list.

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        n = len(prices)
        buy = [0] * (n + 2)
        sell = [0] * (n + 2)
        for i in range(n - 1, -1, -1):
            buy[i] = max(buy[i + 1], sell[i + 1] - prices[i])
            sell[i] = max(sell[i + 1], buy[i + 2] + prices[i])
        return buy[0]
```

- Time: O(n)
- Space: O(n)

## Constant space

A day only needs the values of the next day, and `buy` of the day after that. Keeping those three
numbers is enough.

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        buy_next = buy_after = sell_next = 0
        for price in reversed(prices):
            buy = max(buy_next, sell_next - price)
            sell_next = max(sell_next, buy_after + price)
            buy_after, buy_next = buy_next, buy
        return buy_next
```

- Time: O(n)
- Space: O(1)
