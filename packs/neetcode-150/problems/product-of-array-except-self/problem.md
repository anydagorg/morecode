You are given a list of integers `nums`. Build a list `answer` of the same length in which
`answer[i]` is the result of multiplying together all the values of `nums` other than the one at
position `i`, and return it.

Solve it in O(n) time and do not use division.

## Examples

**Example 1**

```
Input: nums = [2, 3, 4, 5]
Output: [60, 40, 30, 24]
```

`answer[0]` is `3 * 4 * 5 = 60`.

**Example 2**

```
Input: nums = [-2, 1, 0, 4, -1]
Output: [0, 0, 8, 0, 0]
```

Every product except the one that skips the 0 includes the 0.

**Example 3**

```
Input: nums = [6, -7]
Output: [-7, 6]
```

## Constraints

- `2 <= len(nums) <= 10^5`
- `-30 <= nums[i] <= 30`
- The product of every prefix and every suffix of `nums` fits in a signed 32-bit integer.
- Every `answer[i]` fits in a signed 32-bit integer.

**Follow up:** can you use only O(1) extra space? The returned list does not count.
