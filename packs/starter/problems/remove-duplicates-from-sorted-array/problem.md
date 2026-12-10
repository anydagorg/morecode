The list `nums` is sorted in non-decreasing order. Remove the repeated values **in place**, so that
each value appears once, keeping the original order.

Return `k`, the number of distinct values. After the call, the first `k` items of `nums` must be
those values, in order. Whatever is left after position `k - 1` is ignored. Do not build a second
list to hold the answer.

## Examples

**Example 1**

```
Input: nums = [2, 2, 3, 7, 7, 7]
Output: 3, with nums starting [2, 3, 7]
```

**Example 2**

```
Input: nums = [-1, 0, 0, 0, 4, 5, 5]
Output: 4, with nums starting [-1, 0, 4, 5]
```

**Example 3**

```
Input: nums = [9]
Output: 1, with nums starting [9]
```

## Constraints

- `1 <= len(nums) <= 3 * 10^4`
- `-100 <= nums[i] <= 100`
- `nums` is sorted in non-decreasing order.
