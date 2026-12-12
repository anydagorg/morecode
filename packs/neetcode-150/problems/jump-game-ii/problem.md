Each entry of the list `nums` is the longest hop allowed from that position: standing at index `i`,
you may move forward to any index from `i + 1` to `i + nums[i]`, staying inside the list.

You begin at index `0`. Return the smallest number of jumps that takes you to the last index. Every
input allows you to get there.

## Examples

**Example 1**

```
Input: nums = [2, 4, 1, 1, 3, 1, 1]
Output: 3
```

Jump from index 0 to index 1, then to index 4, then to index 6. Two jumps cannot get further than
index 5.

**Example 2**

```
Input: nums = [3, 0, 0, 5, 0, 0]
Output: 2
```

**Example 3**

```
Input: nums = [0]
Output: 0
```

The start is already the last index.

## Constraints

- `1 <= len(nums) <= 10^4`
- `0 <= nums[i] <= 1000`
- The last index can always be reached from index `0`.
