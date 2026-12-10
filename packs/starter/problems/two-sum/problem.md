You get a list of integers `nums` and an integer `target`. Pick two different positions whose values
add up to `target`, and return those two positions. The order of the two positions does not matter.

Exactly one such pair exists, and you cannot use the same position twice.

## Examples

**Example 1**

```
Input: nums = [3, 7, 11, 25], target = 10
Output: [0, 1]
```

`nums[0] + nums[1]` is `3 + 7 = 10`.

**Example 2**

```
Input: nums = [1, 3, 4], target = 7
Output: [1, 2]
```

**Example 3**

```
Input: nums = [1, 1], target = 2
Output: [0, 1]
```

The two values are equal, but they sit at different positions.

## Constraints

- `2 <= len(nums) <= 10^4`
- `-10^9 <= nums[i], target <= 10^9`
- Exactly one pair adds up to `target`.
