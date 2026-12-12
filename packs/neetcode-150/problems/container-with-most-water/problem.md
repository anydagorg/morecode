A row of vertical walls stands on flat ground, one wall at each position `0, 1, …, n - 1`. The
list `height` gives their heights: wall `i` is `height[i]` tall.

Choose two of the walls to hold water between them. The water can only rise to the top of the
lower one, and it spans the distance between their positions, so walls `i < j` hold
`min(height[i], height[j]) * (j - i)`. The other walls do not get in the way, and nothing can be
tilted.

Return the largest amount of water any pair of walls can hold.

## Examples

**Example 1**

```
Input: height = [2, 7, 3, 8, 4, 6]
Output: 24
```

Walls 1 and 5, of heights 7 and 6, are 4 apart and hold `6 * 4 = 24`.

**Example 2**

```
Input: height = [3, 3]
Output: 3
```

**Example 3**

```
Input: height = [1, 2, 9, 9, 2, 1]
Output: 9
```

The two tallest walls, 2 and 3, are neighbours and hold `9 * 1 = 9`. That beats the wider but
lower pairs, such as walls 1 and 4 with `2 * 3 = 6`.

## Constraints

- `n == len(height)`
- `2 <= n <= 10^5`
- `0 <= height[i] <= 10^4`
