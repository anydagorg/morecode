Take a list of different integers in increasing order and *rotate* it some number of times: one
rotation takes the last element and puts it at the front. For example, `[1, 2, 3, 4]` rotated once
is `[4, 1, 2, 3]`.

You are given the list `nums` that results. Return its smallest element.

Your solution must run in O(log n) time.

## Examples

**Example 1**

```
Input: nums = [6, 7, 9, 2, 4]
Output: 2
```

This is `[2, 4, 6, 7, 9]` rotated 3 times.

**Example 2**

```
Input: nums = [8, 10, 12, 14, 1, 3, 5]
Output: 1
```

**Example 3**

```
Input: nums = [21, 23, 25, 27]
Output: 21
```

A rotation by the full length, 4 here, leaves the list in order.

## Constraints

- `1 <= len(nums) <= 5000`
- `-5000 <= nums[i] <= 5000`
- All values in `nums` are distinct.
- `nums` is an increasing list rotated between `1` and `len(nums)` times.
