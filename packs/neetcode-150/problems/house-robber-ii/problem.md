A burglar has found a ring of houses, and `nums[i]` is the cash kept in house `i`. Because the
street is a circle, the last house stands right next to the first one. Neighbouring houses share an
alarm: breaking into two houses that stand side by side on the same night sets it off.

Return the largest total the burglar can take in one night without ever triggering an alarm.

## Examples

**Example 1**

```
Input: nums = [4, 1, 2, 7]
Output: 8
```

Houses 0 and 3 are neighbours on the ring, so the best choice is houses 1 and 3.

**Example 2**

```
Input: nums = [6, 6, 6]
Output: 6
```

With three houses, any two of them are neighbours.

**Example 3**

```
Input: nums = [2, 9, 8, 3, 6]
Output: 15
```

Take houses 1 and 4.

## Constraints

- `1 <= len(nums) <= 100`
- `0 <= nums[i] <= 1000`
- A single house has no neighbour, so it can be taken.
