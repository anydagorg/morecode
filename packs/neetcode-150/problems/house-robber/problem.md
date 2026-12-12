A burglar has a row of houses in front of them, and `nums[i]` is the cash kept in house `i`.
Neighbouring houses share an alarm: breaking into two houses that stand side by side on the same
night sets it off.

Return the largest total the burglar can take in one night without ever triggering an alarm.

## Examples

**Example 1**

```
Input: nums = [4, 1, 2, 7]
Output: 11
```

Take houses 0 and 3, for `4 + 7`.

**Example 2**

```
Input: nums = [3, 10, 3, 1, 2]
Output: 12
```

Take houses 1 and 4. Skipping two houses in a row is allowed.

**Example 3**

```
Input: nums = [5]
Output: 5
```

## Constraints

- `1 <= len(nums) <= 100`
- `0 <= nums[i] <= 400`
