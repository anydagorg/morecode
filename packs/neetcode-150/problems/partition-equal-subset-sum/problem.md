You are given a list of positive integers `nums`. Decide whether its elements can be split into two
groups with the same total. Every element goes into exactly one of the two groups, and the groups
need not be contiguous or equally large.

Return `True` if such a split exists and `False` if it does not.

## Examples

**Example 1**

```
Input: nums = [3, 1, 4, 2]
Output: true
```

`[3, 2]` and `[1, 4]` both add up to 5.

**Example 2**

```
Input: nums = [2, 2, 5]
Output: false
```

The total, 9, is odd.

**Example 3**

```
Input: nums = [1, 2, 9]
Output: false
```

The total is even, but no group adds up to 6.

## Constraints

- `1 <= len(nums) <= 200`
- `1 <= nums[i] <= 100`
