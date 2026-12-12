A bar chart is drawn from the list `heights`: bar `i` is `heights[i]` units tall and one unit wide,
and the bars stand side by side on a common baseline with no gaps.

Picture an upright rectangle drawn entirely within the filled area of the chart. It may span several
neighbouring bars, but it can be no taller than the shortest bar it covers. Return the area of the
biggest such rectangle.

## Examples

**Example 1**

```
Input: heights = [1, 5, 6, 4, 2]
Output: 12
```

Height 4 across the bars of heights 5, 6 and 4 gives `4 * 3 = 12`.

**Example 2**

```
Input: heights = [4, 0, 3, 3, 3]
Output: 9
```

No rectangle can cross the empty bar.

**Example 3**

```
Input: heights = [1, 2, 3, 4, 5]
Output: 9
```

## Constraints

- `1 <= len(heights) <= 10^5`
- `0 <= heights[i] <= 10^4`
