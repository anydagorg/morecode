`coins` lists some coin values, all different, and you have an unlimited supply of each. Count the
ways to pay exactly `amount` with them.

Only how many coins of each value are used matters: paying `1 + 3` and paying `3 + 1` are the same
way. Return `0` if the amount cannot be paid at all.

## Examples

**Example 1**

```
Input: amount = 6, coins = [1, 3, 4]
Output: 4
```

The ways are `1+1+1+1+1+1`, `1+1+1+3`, `3+3` and `1+1+4`.

**Example 2**

```
Input: amount = 9, coins = [4, 6]
Output: 0
```

Even coins can never add up to an odd amount.

**Example 3**

```
Input: amount = 0, coins = [7]
Output: 1
```

There is exactly one way to pay nothing: use no coin.

## Constraints

- `0 <= amount <= 5000`
- `1 <= len(coins) <= 300`
- `1 <= coins[i] <= 5000`
- The values in `coins` are all different.
- The answer fits in a signed 32-bit integer.
