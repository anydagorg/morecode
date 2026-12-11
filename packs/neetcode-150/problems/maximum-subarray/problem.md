You are given a list of integers `nums`. A *subarray* is a non-empty run of neighbouring elements.
Of all the subarrays of `nums`, find the one whose elements add up to the most, and return that
total.

## Examples

**Example 1**

```
Input: nums = [4, -7, 3, -1, 5, -4]
Output: 7
```

The run `[3, -1, 5]` adds up to 7, and no other run does better.

**Example 2**

```
Input: nums = [-6, -2, -9]
Output: -2
```

A subarray cannot be empty, so the best choice here is the single element -2.

**Example 3**

```
Input: nums = [2, 6, 1]
Output: 9
```

Every element is positive, so the whole list is the best run.

## Constraints

- `1 <= len(nums) <= 10^5`
- `-10^4 <= nums[i] <= 10^4`
