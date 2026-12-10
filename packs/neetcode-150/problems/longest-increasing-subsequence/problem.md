You are given a list of integers `nums`. By deleting any number of elements (possibly none) and
keeping the rest in their original order, you get a subsequence.

Return the length of the longest subsequence in which each value is strictly greater than the one
before it.

## Examples

**Example 1**

```
Input: nums = [5, 2, 8, 6, 3, 6, 9, 5]
Output: 4
```

One such subsequence is `[2, 3, 6, 9]`.

**Example 2**

```
Input: nums = [4, 4, 4]
Output: 1
```

Equal values are not an increase.

**Example 3**

```
Input: nums = [-1, 3, 4, 5, 2, 2]
Output: 4
```

## Constraints

- `1 <= len(nums) <= 2500`
- `-10^4 <= nums[i] <= 10^4`
