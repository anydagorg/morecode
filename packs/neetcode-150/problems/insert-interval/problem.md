A calendar of busy periods is stored as `intervals`, a list of `[start, end]` pairs sorted by
start, in which no two periods share any point. You are given one more period, `newInterval`.

Add it to the calendar. Wherever the new period overlaps existing ones, even at a single end point,
combine them into one period that covers them all. Return the resulting list, again sorted by start
and with no two periods sharing a point.

## Examples

**Example 1**

```
Input: intervals = [[1, 4], [8, 10], [15, 18]], newInterval = [5, 6]
Output: [[1, 4], [5, 6], [8, 10], [15, 18]]
```

The new period fits in a free gap, so nothing is combined.

**Example 2**

```
Input: intervals = [[1, 4], [8, 10], [15, 18]], newInterval = [4, 9]
Output: [[1, 10], [15, 18]]
```

`[4, 9]` touches `[1, 4]` at 4 and overlaps `[8, 10]`, so the three become one.

**Example 3**

```
Input: intervals = [], newInterval = [2, 2]
Output: [[2, 2]]
```

## Constraints

- `0 <= len(intervals) <= 10^4`
- `len(intervals[i]) == 2` and `len(newInterval) == 2`
- `0 <= start <= end <= 10^5` for every interval, including `newInterval`
- `intervals` is sorted by start.
- Each interval in `intervals` starts after the one before it ends.
