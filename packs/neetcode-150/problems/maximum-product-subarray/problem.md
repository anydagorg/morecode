You are given a list of integers `nums`. Pick a non-empty run of neighbouring elements and multiply
them together.

Return the largest product any such run can give.

## Examples

**Example 1**

```
Input: nums = [3, -1, 4, 5]
Output: 20
```

The run `[4, 5]` gives 20. Going back to include the `-1` would make the product negative.

**Example 2**

```
Input: nums = [-2, 3, -4]
Output: 24
```

The two negative numbers cancel, so the whole list is best.

**Example 3**

```
Input: nums = [-3, 0, -2]
Output: 0
```

A run cannot skip the `0` to join `-3` and `-2`.

## Constraints

- `1 <= len(nums) <= 2 * 10^4`
- `-10 <= nums[i] <= 10`
- The product of every run of neighbouring elements fits in a signed 32-bit integer.
