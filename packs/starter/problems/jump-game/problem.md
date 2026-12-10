You stand on the first position of a list `nums`. The number `nums[i]` is the furthest you may jump
forward from position `i`; any shorter jump is allowed too. Decide whether you can reach the last
position.

## Examples

**Example 1**

```
Input: nums = [1, 2, 0, 1]
Output: true
```

Jump 1 to position 1, then 2 to the end.

**Example 2**

```
Input: nums = [2, 1, 0, 3]
Output: false
```

Every route stops at the `0`.

**Example 3**

```
Input: nums = [0]
Output: true
```

You start on the last position.

## Constraints

- `1 <= len(nums) <= 10^4`
- `0 <= nums[i] <= 10^5`
