This time the list `nums` is allowed to contain the same value several times. Return all the
different groups of values you can pick from it, the empty group included.

Two groups are the same when they hold the same values the same number of times, no matter which
positions they were picked from, and each group must be listed only once. Any order is accepted,
both for the list of groups and inside a group.

## Examples

**Example 1**

```
Input: nums = [4, 7, 4]
Output: [[], [4], [7], [4, 4], [4, 7], [4, 4, 7]]
```

`[4, 7]` can be picked in two ways, but it is listed once.

**Example 2**

```
Input: nums = [3, 3, 3]
Output: [[], [3], [3, 3], [3, 3, 3]]
```

**Example 3**

```
Input: nums = [-2, 5]
Output: [[], [-2], [5], [-2, 5]]
```

## Constraints

- `1 <= len(nums) <= 10`
- `-10 <= nums[i] <= 10`
