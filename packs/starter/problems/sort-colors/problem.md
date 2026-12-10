A list `nums` holds only the values `0`, `1` and `2`, standing for three colours. Reorder it **in
place** so that all the `0`s come first, then all the `1`s, then all the `2`s.

Do not use the language's built-in sort. The method returns nothing: the judge looks at `nums` after
the call.

## Examples

**Example 1**

```
Input: nums = [1, 2, 0, 1, 0, 2]
Output: [0, 0, 1, 1, 2, 2]
```

**Example 2**

```
Input: nums = [2, 1]
Output: [1, 2]
```

**Example 3**

```
Input: nums = [0]
Output: [0]
```

## Constraints

- `1 <= len(nums) <= 300`
- `nums[i]` is `0`, `1` or `2`.
