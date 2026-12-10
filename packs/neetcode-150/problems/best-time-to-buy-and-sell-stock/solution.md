## Brute force

Try every buying day with every later selling day.

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        best = 0
        for i, buy in enumerate(prices):
            for sell in prices[i + 1 :]:
                best = max(best, sell - buy)
        return best
```

- Time: O(n²)
- Space: O(n) for the slices

## Two pointers

Keep a buying day and move a selling day to the right. When the price there is lower than the
buying price, that day is a better one to buy on from now.

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        buy = 0
        best = 0
        for sell in range(1, len(prices)):
            if prices[sell] < prices[buy]:
                buy = sell
            else:
                best = max(best, prices[sell] - prices[buy])
        return best
```

- Time: O(n)
- Space: O(1)

## Lowest price so far

The same idea needs no indices: the best sale on a day uses the lowest price up to that day.

```python
class Solution:
    def maxProfit(self, prices: list[int]) -> int:
        lowest = prices[0]
        best = 0
        for price in prices:
            lowest = min(lowest, price)
            best = max(best, price - lowest)
        return best
```

- Time: O(n)
- Space: O(1)
