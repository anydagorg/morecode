Given a list of integers `nums` and a number `k`, find the value that would sit in position `k` if
the list were arranged from largest to smallest, counting positions from 1.

Repeated values each take a position of their own, so this is not the `k`-th largest *different*
value. As a challenge, try not to sort the whole list.

## Examples

**Example 1**

```
Input: nums = [7, 2, 9, 4, 1], k = 2
Output: 7
```

From largest to smallest the list reads 9, 7, 4, 2, 1.

**Example 2**

```
Input: nums = [5, 8, 8, 3, 5, 8], k = 3
Output: 8
```

The three 8s fill positions 1 to 3.

**Example 3**

```
Input: nums = [-4], k = 1
Output: -4
```

## Constraints

- `1 <= k <= len(nums) <= 10^5`
- `-10^4 <= nums[i] <= 10^4`
