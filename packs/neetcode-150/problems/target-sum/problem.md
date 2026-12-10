You are given a list of non-negative integers `nums` and an integer `target`. Put either a `+` or a
`-` in front of every number, keeping the numbers in their order, and add everything up.

Return how many of these sign choices give a total equal to `target`. Choices are told apart by
position, so putting `+0` or `-0` in the same place counts as two different ones.

## Examples

**Example 1**

```
Input: nums = [2, 3, 5], target = 0
Output: 2
```

`+2 +3 -5` and `-2 -3 +5` both give 0.

**Example 2**

```
Input: nums = [1, 2, 3], target = 2
Output: 1
```

Only `+1 -2 +3` gives 2.

**Example 3**

```
Input: nums = [0, 0, 4], target = 4
Output: 4
```

The 4 needs a `+`, and each of the two zeros can take either sign.

## Constraints

- `1 <= len(nums) <= 20`
- `0 <= nums[i] <= 1000`
- `sum(nums) <= 1000`
- `-1000 <= target <= 1000`
