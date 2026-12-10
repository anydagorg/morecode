Each entry `[start, end]` of `intervals` is a closed interval. Combine all intervals that overlap,
including ones that only touch at an end point, and return the resulting intervals, which no longer
overlap and together cover the same points. The order of the intervals you return does not matter.

## Examples

**Example 1**

```
Input: intervals = [[5, 8], [1, 4], [3, 6], [10, 12]]
Output: [[1, 8], [10, 12]]
```

**Example 2**

```
Input: intervals = [[2, 3], [3, 7]]
Output: [[2, 7]]
```

They touch at `3`, so they merge.

**Example 3**

```
Input: intervals = [[1, 2], [4, 5]]
Output: [[1, 2], [4, 5]]
```

## Constraints

- `1 <= len(intervals) <= 10^4`
- `0 <= start <= end <= 10^4`
