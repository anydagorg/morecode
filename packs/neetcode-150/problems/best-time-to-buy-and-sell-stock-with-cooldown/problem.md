A list `prices` holds the price of one share on consecutive days: `prices[i]` is the price on day
`i`. Starting with no share, you may buy and sell as often as you want, under two rules:

- You can hold at most one share, so you have to sell it before buying again.
- The day right after a sale is a rest day on which you cannot buy.

Return the largest total profit you can reach. Making no trade at all is allowed and earns `0`.

## Examples

**Example 1**

```
Input: prices = [2, 6, 7, 1, 5]
Output: 8
```

Buy at 2, sell at 6, rest while the price is 7, then buy at 1 and sell at 5.

**Example 2**

```
Input: prices = [3, 8, 2, 9]
Output: 7
```

Selling at 8 would forbid buying at 2 the next day, so a single trade from 2 to 9 is better.

**Example 3**

```
Input: prices = [9, 7, 4, 1]
Output: 0
```

The price only falls, so the best choice is not to trade.

## Constraints

- `1 <= len(prices) <= 5000`
- `0 <= prices[i] <= 1000`
