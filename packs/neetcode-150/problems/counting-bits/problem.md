You are given an integer `n` that is zero or more. For every number from 0 to `n`, count the ones in
its binary form. Return a list of length `n + 1` whose entry at index `i` is the count for `i`.

Can you do it in O(n) total time, without a built-in that counts bits?

## Examples

**Example 1**

```
Input: n = 4
Output: [0, 1, 1, 2, 1]
```

The numbers 0 to 4 in binary are `0`, `1`, `10`, `11` and `100`.

**Example 2**

```
Input: n = 7
Output: [0, 1, 1, 2, 1, 2, 2, 3]
```

**Example 3**

```
Input: n = 0
Output: [0]
```

## Constraints

- `0 <= n <= 10^5`
