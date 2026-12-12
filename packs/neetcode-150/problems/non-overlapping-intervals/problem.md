Each pair `[start, end]` in `intervals` is a stretch of the number line. Two of them overlap when
they share more than an end point: `[2, 5]` and `[4, 8]` overlap, while `[2, 5]` and `[5, 8]` only
touch, which is allowed.

You want to delete some intervals so that none of the remaining ones overlap each other. Return the
smallest number you have to delete.

## Examples

**Example 1**

```
Input: intervals = [[1, 10], [2, 3], [4, 5], [6, 7]]
Output: 1
```

Deleting the long `[1, 10]` leaves three intervals that are well apart.

**Example 2**

```
Input: intervals = [[5, 9], [1, 5], [9, 12]]
Output: 0
```

They only touch, so nothing has to go.

**Example 3**

```
Input: intervals = [[0, 2], [0, 2], [1, 3], [1, 3]]
Output: 3
```

Every two of these overlap, so just one can stay.

## Constraints

- `1 <= len(intervals) <= 10^5`
- `len(intervals[i]) == 2`
- `-5 * 10^4 <= start < end <= 5 * 10^4`
