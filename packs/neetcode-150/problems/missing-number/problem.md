The list `nums` has length `n` and holds `n` different integers, each between 0 and `n` inclusive.
That range contains `n + 1` integers, so exactly one of them is not in the list. Return it.

Can you do it in O(n) time with only a constant amount of extra memory?

## Examples

**Example 1**

```
Input: nums = [2, 0, 4, 1]
Output: 3
```

The list has 4 numbers, so they come from 0 to 4, and 3 is the one left out.

**Example 2**

```
Input: nums = [0, 1, 2]
Output: 3
```

Nothing is missing below 3, so the missing number is `n` itself.

**Example 3**

```
Input: nums = [1]
Output: 0
```

## Constraints

- `n == len(nums)`
- `1 <= n <= 10^4`
- `0 <= nums[i] <= n`
- All values in `nums` are different.
