Numbers arrive one at a time, and after each arrival you must name the `k`th largest of all the
numbers seen so far.

Write the class `KthLargest`:

- `KthLargest(k, nums)` starts the stream with the numbers of `nums`.
- `add(val)` adds `val` to the stream and returns the `k`th largest number in it.

The `k`th largest is counted with repeats: in `[7, 7, 5]` the largest is `7`, the 2nd largest is also
`7`, and the 3rd largest is `5`.

## Examples

**Example 1**

```
Input: k = 3, nums = [8, 2, 5], calls = [["add", 1], ["add", 6], ["add", 9]]
Output: [2, 5, 6]
```

Each call's result, in order. After adding `6` the numbers are `8, 6, 5, 2, 1`, and the third of
them is `5`.

**Example 2**

```
Input: k = 2, nums = [4], calls = [["add", 4], ["add", 10], ["add", 7]]
Output: [4, 4, 7]
```

`nums` may start one number short of `k`: the first `add` makes up the count.

**Example 3**

```
Input: k = 1, nums = [], calls = [["add", -3], ["add", -8], ["add", 0]]
Output: [-3, -3, 0]
```

## Constraints

- `0 <= len(nums) <= 10^4`
- `1 <= k <= len(nums) + 1`
- `-10^4 <= nums[i], val <= 10^4`
- At most `10^4` calls to `add`.
