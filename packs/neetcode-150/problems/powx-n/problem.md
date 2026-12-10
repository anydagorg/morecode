Compute `x` to the power `n` for a real number `x` and a whole number `n`, which may be negative or
zero, and return the result.

Write the exponentiation yourself, and note how large `n` can be. An answer is accepted when it is
within a relative error of `10^-5` of the expected value.

## Examples

**Example 1**

```
Input: x = 1.5, n = 4
Output: 5.0625
```

**Example 2**

```
Input: x = 5.0, n = -2
Output: 0.04
```

A negative exponent gives `1 / 5^2`.

**Example 3**

```
Input: x = -2.0, n = 5
Output: -32.0
```

## Constraints

- `-100.0 < x < 100.0`
- `-2^31 <= n <= 2^31 - 1`
- `x != 0` or `n > 0`
- `-10^4 <= x^n <= 10^4`
