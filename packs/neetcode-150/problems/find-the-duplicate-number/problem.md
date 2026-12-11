The list `nums` has `n + 1` entries, every one of them a whole number from `1` to `n`. With more
entries than possible values, something has to repeat. Exactly one value does, and it may show up
twice or many more times. Return that value.

The real exercise is to do this while leaving `nums` unchanged and using only O(1) extra memory.

## Examples

**Example 1**

```
Input: nums = [4, 2, 5, 1, 3, 5]
Output: 5
```

**Example 2**

```
Input: nums = [2, 2, 2, 2]
Output: 2
```

The repeated value can fill the whole list.

**Example 3**

```
Input: nums = [1, 4, 3, 4, 2]
Output: 4
```

## Constraints

- `1 <= n <= 10^5`
- `len(nums) == n + 1`
- `1 <= nums[i] <= n`
- Exactly one value appears more than once; every other value appears at most once.
