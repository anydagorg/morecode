## Repeated multiplication

Multiply by `x` exactly `|n|` times, and take the reciprocal if `n` is negative. This is far too
slow when `n` is in the billions.

```python
class Solution:
    def myPow(self, x: float, n: int) -> float:
        result = 1.0
        for _ in range(abs(n)):
            result *= x
        return result if n >= 0 else 1.0 / result
```

- Time: O(|n|)
- Space: O(1)

## Halving the exponent (recursive)

`x^m` equals `(x²)^(m // 2)`, with one extra factor of `x` when `m` is odd, so each call halves the
exponent.

```python
class Solution:
    def myPow(self, x: float, n: int) -> float:
        def power(base: float, m: int) -> float:
            if m == 0:
                return 1.0
            half = power(base * base, m // 2)
            return base * half if m % 2 else half

        result = power(x, abs(n))
        return result if n >= 0 else 1.0 / result
```

- Time: O(log |n|)
- Space: O(log |n|) for the recursion

## Binary exponentiation (iterative)

Read the bits of `|n|` from the lowest. `square` runs through `x`, `x²`, `x⁴`, …, and is multiplied
into the result whenever the current bit is 1.

```python
class Solution:
    def myPow(self, x: float, n: int) -> float:
        result = 1.0
        square = x
        remaining = abs(n)
        while remaining:
            if remaining & 1:
                result *= square
            square *= square
            remaining >>= 1
        return result if n >= 0 else 1.0 / result
```

- Time: O(log |n|)
- Space: O(1)
