You are given a list of integers `nums` in no particular order. A *consecutive run* is a set of
values from the list that can be written as `x, x + 1, x + 2, …` with no number missing. The
values may sit anywhere in `nums`, and a repeated value counts only once.

Return the size of the largest consecutive run, or 0 if the list is empty.

Your solution should take O(n) time.

## Examples

**Example 1**

```
Input: nums = [40, 12, 9, 11, 10, 41]
Output: 4
```

The longest run is `9, 10, 11, 12`.

**Example 2**

```
Input: nums = [2, -1, 0, 1, 1, 0]
Output: 4
```

The run `-1, 0, 1, 2` has four values; the repeats add nothing.

**Example 3**

```
Input: nums = []
Output: 0
```

## Constraints

- `0 <= len(nums) <= 10^5`
- `-10^9 <= nums[i] <= 10^9`
