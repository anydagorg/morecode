You have coins of several values, listed in `coins`, and as many of each value as you like. You
must pay exactly `amount`.

Return the smallest number of coins that adds up to `amount`, or `-1` if no selection of coins adds
up to it.

## Examples

**Example 1**

```
Input: coins = [1, 5, 6, 9], amount = 11
Output: 2
```

`5 + 6` uses two coins. Starting with the biggest coin, `9 + 1 + 1`, would take three.

**Example 2**

```
Input: coins = [4, 6], amount = 9
Output: -1
```

Even values can never add up to an odd amount.

**Example 3**

```
Input: coins = [7, 3], amount = 0
Output: 0
```

## Constraints

- `1 <= len(coins) <= 12`
- `1 <= coins[i] <= 2^31 - 1`
- The values in `coins` are all different.
- `0 <= amount <= 10^4`
