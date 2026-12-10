`nums` is a list of distinct integers arranged from smallest to largest, and `target` is a single
integer. Find where `target` sits in the list and return that index. When the list does not hold
it, return `-1`.

Aim for a running time of O(log n): there is no need to look at every element.

## Examples

**Example 1**

```
Input: nums = [-8, -3, 1, 6, 10, 14, 21], target = 14
Output: 5
```

`nums[5]` is `14`.

**Example 2**

```
Input: nums = [2, 5, 9, 11], target = 7
Output: -1
```

`7` would belong between `5` and `9`, but it is not there.

**Example 3**

```
Input: nums = [42], target = 42
Output: 0
```

## Constraints

- `1 <= len(nums) <= 10^4`
- `-10^4 < nums[i], target < 10^4`
- The values of `nums` are all different.
- `nums` is sorted in increasing order.
