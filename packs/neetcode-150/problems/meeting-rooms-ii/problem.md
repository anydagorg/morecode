A list of meetings is given as `[start, end]` pairs of times, in no particular order. Every meeting
needs a room for itself while it lasts. A room is free again the moment a meeting ends, so another
may start in it at that same time.

Return the fewest rooms with which all the meetings can be held.

## Examples

**Example 1**

```
Input: intervals = [[9, 11], [10, 12], [11, 13], [12, 14]]
Output: 2
```

One room can hold `[9, 11]` and then `[11, 13]`, and a second one the other two.

**Example 2**

```
Input: intervals = [[1, 8], [2, 7], [3, 6], [9, 10]]
Output: 3
```

The first three meetings are all running between times 3 and 6.

**Example 3**

```
Input: intervals = [[4, 5]]
Output: 1
```

## Constraints

- `1 <= len(intervals) <= 10^4`
- `len(intervals[i]) == 2`
- `0 <= start < end <= 10^6`
