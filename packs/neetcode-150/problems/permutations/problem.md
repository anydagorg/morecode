The list `nums` holds integers that are all different from one another. List every order in which
those values can be arranged, using each of them exactly once per arrangement.

The arrangements may come out in any order. Inside one arrangement the order is what makes it
distinct, so `[1, 2]` and `[2, 1]` are two different answers.

## Examples

**Example 1**

```
Input: nums = [2, 5, 8]
Output: [[2, 5, 8], [2, 8, 5], [5, 2, 8], [5, 8, 2], [8, 2, 5], [8, 5, 2]]
```

Three values can be arranged in `3! = 6` ways.

**Example 2**

```
Input: nums = [4, -1]
Output: [[4, -1], [-1, 4]]
```

**Example 3**

```
Input: nums = [6]
Output: [[6]]
```

## Constraints

- `1 <= len(nums) <= 6`
- `-10 <= nums[i] <= 10`
- All values in `nums` are different.
