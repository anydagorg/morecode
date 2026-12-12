You are given an integer `n` that fits in 32 bits without a sign. Write it as exactly 32 binary
digits, padding with zeros on the left, then read those digits backwards. Return the number that the
reversed digits spell, again as an unsigned value.

## Examples

**Example 1**

```
Input: n = 5
Output: 2684354560
```

5 is `00000000000000000000000000000101`; backwards that is `10100000000000000000000000000000`.

**Example 2**

```
Input: n = 2147483648
Output: 1
```

Only the highest of the 32 bits is set, so it becomes the lowest.

**Example 3**

```
Input: n = 4294901760
Output: 65535
```

The upper 16 bits are all ones, and they swap places with the lower 16 zeros.

## Constraints

- `0 <= n <= 2^32 - 1`
