The list `prices` holds the price of one share on each of a series of days: it costs `prices[i]`
on day `i`.

You may trade at most once: buy a single share on one day, then sell it on a later day. Return the
most money that trade can earn. If every possible trade loses money or breaks even, return `0`.

## Examples

**Example 1**

```
Input: prices = [8, 2, 6, 4, 9, 3]
Output: 7
```

Buy on day 1 at 2 and sell on day 4 at 9.

**Example 2**

```
Input: prices = [9, 7, 5, 2, 1]
Output: 0
```

The price only falls, so it is best not to trade.

**Example 3**

```
Input: prices = [5, 9, 1, 3]
Output: 4
```

Buy at 5 and sell at 9. The lowest price, 1, comes too late to sell at 9.

## Constraints

- `1 <= len(prices) <= 10^5`
- `0 <= prices[i] <= 10^4`
