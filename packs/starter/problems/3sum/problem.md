Given a list of integers `nums`, find every triple of values taken from three different positions
whose sum is zero. Return each distinct triple once: two triples with the same three values are the
same, whatever positions they came from. The order of the triples, and of the values inside one,
does not matter.

## Examples

**Example 1**

```
Input: nums = [-3, 1, 2, -1, 0, 1]
Output: [[-3, 1, 2], [-1, 0, 1]]
```

**Example 2**

```
Input: nums = [2, 4, 5]
Output: []
```

**Example 3**

```
Input: nums = [0, 0, 0, 0]
Output: [[0, 0, 0]]
```

Many positions give the same triple, which is listed once.

## Constraints

- `3 <= len(nums) <= 3000`
- `-10^5 <= nums[i] <= 10^5`
