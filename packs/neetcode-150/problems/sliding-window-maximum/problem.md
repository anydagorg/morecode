A frame that covers `k` consecutive items is placed on the integer list `nums`, starting at its left
end. It is then pushed one position to the right at a time, until it touches the right end.

For every place the frame stops, including the first, note the largest value inside it. Return those
maxima as a list, from left to right.

## Examples

**Example 1**

```
Input: nums = [4, 2, 7, 1, 3, 6, 5], k = 3
Output: [7, 7, 7, 6, 6]
```

The frames are `[4, 2, 7]`, `[2, 7, 1]`, `[7, 1, 3]`, `[1, 3, 6]` and `[3, 6, 5]`.

**Example 2**

```
Input: nums = [9, 8, 7, 6], k = 2
Output: [9, 8, 7]
```

**Example 3**

```
Input: nums = [-5, -2, -9], k = 3
Output: [-2]
```

The frame covers the whole list, so it stops only once.

## Constraints

- `1 <= len(nums) <= 10^5`
- `-10^4 <= nums[i] <= 10^4`
- `1 <= k <= len(nums)`
