Each entry `[left, right]` of `intervals` is a closed range of integers, covering both of its ends.
Its length is the count of integers inside it, `right - left + 1`.

You also get a list `queries`. For every query value, find the shortest range that contains it.
Return a list with one number per query, in the order the queries were given: the length of that
shortest range, or `-1` when no range contains the value.

## Examples

**Example 1**

```
Input: intervals = [[1, 9], [3, 5], [4, 4], [12, 15]], queries = [4, 5, 8, 10, 13]
Output: [1, 3, 9, -1, 4]
```

The value 4 lies in `[1, 9]`, `[3, 5]` and `[4, 4]`, and the last is the shortest. Nothing contains
10.

**Example 2**

```
Input: intervals = [[2, 6]], queries = [1, 2, 6, 7]
Output: [-1, 5, 5, -1]
```

**Example 3**

```
Input: intervals = [[5, 10], [5, 7], [8, 10]], queries = [9, 6, 5]
Output: [3, 3, 3]
```

## Constraints

- `1 <= len(intervals) <= 10^5`
- `1 <= len(queries) <= 10^5`
- `len(intervals[i]) == 2`
- `1 <= left <= right <= 10^7`
- `1 <= queries[j] <= 10^7`
