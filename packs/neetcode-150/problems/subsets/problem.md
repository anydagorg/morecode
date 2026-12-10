You are handed a list `nums` of integers, no two of which are equal. Build its power set: every
way of picking some of the values, from picking none of them to picking all of them.

Each selection must appear exactly once. The selections may be listed in any order, and so may the
values inside each one.

## Examples

**Example 1**

```
Input: nums = [3, 6, 9]
Output: [[], [3], [6], [9], [3, 6], [3, 9], [6, 9], [3, 6, 9]]
```

Three values give `2^3 = 8` subsets.

**Example 2**

```
Input: nums = [-4, 1]
Output: [[], [-4], [1], [-4, 1]]
```

**Example 3**

```
Input: nums = [7]
Output: [[], [7]]
```

## Constraints

- `1 <= len(nums) <= 10`
- `-10 <= nums[i] <= 10`
- All values in `nums` are different.
