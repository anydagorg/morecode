A list of different integers was in increasing order, and then may have been *rotated*: cut at
some point, with the two pieces swapped. For example, `[1, 3, 5, 7, 9]` might now be
`[7, 9, 1, 3, 5]`. You do not know where the cut was.

Given this list `nums` and a number `target`, return the index at which `target` sits in `nums`,
or `-1` if it is not there.

Your solution must run in O(log n) time.

## Examples

**Example 1**

```
Input: nums = [7, 9, 1, 3, 5], target = 3
Output: 3
```

`nums[3]` is 3.

**Example 2**

```
Input: nums = [7, 9, 1, 3, 5], target = 8
Output: -1
```

The list holds no 8.

**Example 3**

```
Input: nums = [2], target = 2
Output: 0
```

The only element is the one wanted.

## Constraints

- `1 <= len(nums) <= 5000`
- `-10^4 <= nums[i], target <= 10^4`
- All values in `nums` are distinct.
- `nums` is an increasing list that may have been rotated.
