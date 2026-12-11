## String reversal

Reverse the digits of `abs(x)` as text, put the sign back and test the range. It is short, but the
intermediate value may not fit in 32 bits.

```python
class Solution:
    def reverse(self, x: int) -> int:
        result = int(str(abs(x))[::-1])
        if x < 0:
            result = -result
        return result if -(2**31) <= result <= 2**31 - 1 else 0
```

- Time: O(d), where `d` is the number of digits (at most 10)
- Space: O(d)

## Digit by digit

Peel digits off the end of `abs(x)` and push each onto the result. Test for overflow before the
multiplication, so no value ever exceeds the limit. The limit is one larger for negative numbers.

```python
class Solution:
    def reverse(self, x: int) -> int:
        sign = -1 if x < 0 else 1
        limit = 2**31 - 1 if x >= 0 else 2**31
        rest = abs(x)
        result = 0
        while rest:
            rest, digit = divmod(rest, 10)
            if result > (limit - digit) // 10:
                return 0
            result = result * 10 + digit
        return sign * result
```

- Time: O(d)
- Space: O(1)
