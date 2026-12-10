A non-negative whole number, possibly far too big for a machine integer, is stored as the list
`digits`, one decimal digit per element, with the most significant digit first.

Add one to that number and return the result as a list of digits in the same layout.

## Examples

**Example 1**

```
Input: digits = [4, 0, 7]
Output: [4, 0, 8]
```

**Example 2**

```
Input: digits = [5, 9, 9]
Output: [6, 0, 0]
```

The carry passes through both nines.

**Example 3**

```
Input: digits = [9, 9]
Output: [1, 0, 0]
```

Here the result has one more digit than the input.

## Constraints

- `1 <= len(digits) <= 100`
- `0 <= digits[i] <= 9`
- There are no leading zeros: `digits[0]` is `0` only when the number itself is 0.
