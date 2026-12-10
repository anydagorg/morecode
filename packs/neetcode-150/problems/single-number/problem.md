In the list `nums`, one integer occurs a single time and all the others occur exactly twice. Return
the one without a partner.

Aim for a solution that runs in linear time and needs only a constant amount of extra memory.

## Examples

**Example 1**

```
Input: nums = [6, 3, 6]
Output: 3
```

**Example 2**

```
Input: nums = [-4, 9, 2, 9, -4]
Output: 2
```

**Example 3**

```
Input: nums = [17]
Output: 17
```

## Constraints

- `1 <= len(nums) <= 3 * 10^4`
- `-3 * 10^4 <= nums[i] <= 3 * 10^4`
- Exactly one value occurs once; every other value occurs exactly twice.
