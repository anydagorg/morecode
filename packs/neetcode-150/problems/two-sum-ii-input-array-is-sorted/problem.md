The list `numbers` is sorted from smallest to largest (equal values may repeat). Exactly one pair of
its items adds up to the integer `target`. Find that pair and return where its two items are, as
`[i, j]` with `i < j`.

Positions here are counted **from 1**, not from 0: the first item of `numbers` is at position 1. One
item cannot be used twice, but two different items may have the same value.

Aim to use only a constant amount of extra memory.

## Examples

**Example 1**

```
Input: numbers = [2, 5, 8, 12, 19], target = 20
Output: [3, 4]
```

The third and fourth items are 8 and 12.

**Example 2**

```
Input: numbers = [-7, -3, 0, 4, 9], target = 1
Output: [2, 4]
```

**Example 3**

```
Input: numbers = [6, 6], target = 12
Output: [1, 2]
```

## Constraints

- `2 <= len(numbers) <= 3 * 10^4`
- `-1000 <= numbers[i] <= 1000`
- `-1000 <= target <= 1000`
- The values of `numbers` never decrease from left to right.
- Exactly one pair of positions adds up to `target`.
