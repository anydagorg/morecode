You are given a list of integers `nums` and an integer `target`. Find two different positions in
`nums` whose values add up to `target`, and return those two positions in any order.

Every input has exactly one answer, and the same position cannot be used twice.

## Examples

**Example 1**

```
Input: nums = [3, 8, 11, 4], target = 7
Output: [0, 3]
```

`nums[0] + nums[3]` is `3 + 4 = 7`.

**Example 2**

```
Input: nums = [5, 5], target = 10
Output: [0, 1]
```

## Constraints

- `2 <= len(nums) <= 10^4`
- `-10^9 <= nums[i], target <= 10^9`
- Exactly one pair adds up to `target`.
