The list `height` describes a row of vertical bars, each one unit wide, where `height[i]` is the
height of bar `i`. After rain, water collects in the dips between bars. Return how many units of
water the row holds.

## Examples

**Example 1**

```
Input: height = [3, 0, 2, 0, 4]
Output: 7
```

Above positions 1, 2 and 3 the water reaches level 3, holding `3 + 1 + 3 = 7` units.

**Example 2**

```
Input: height = [1, 2, 3]
Output: 0
```

A staircase holds nothing.

**Example 3**

```
Input: height = [5, 1, 1, 5]
Output: 8
```

## Constraints

- `1 <= len(height) <= 10^5`
- `0 <= height[i] <= 10^5`
