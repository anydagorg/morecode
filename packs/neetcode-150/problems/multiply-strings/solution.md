## Partial products, then add

Multiply `num1` by one digit of `num2` at a time, shift that row by its position, and add it to a
running total using string addition.

```python
class Solution:
    def multiply(self, num1: str, num2: str) -> str:
        def add(a: str, b: str) -> str:
            digits = []
            i, j, carry = len(a) - 1, len(b) - 1, 0
            while i >= 0 or j >= 0 or carry:
                total = carry
                if i >= 0:
                    total += int(a[i])
                if j >= 0:
                    total += int(b[j])
                carry, digit = divmod(total, 10)
                digits.append(str(digit))
                i, j = i - 1, j - 1
            return "".join(reversed(digits))

        def times_digit(a: str, d: int) -> str:
            digits = []
            carry = 0
            for ch in reversed(a):
                carry, digit = divmod(int(ch) * d + carry, 10)
                digits.append(str(digit))
            if carry:
                digits.append(str(carry))
            return "".join(reversed(digits))

        result = "0"
        for shift, d in enumerate(reversed(num2)):
            result = add(result, times_digit(num1, int(d)) + "0" * shift)
        return result.lstrip("0") or "0"
```

- Time: O(n · (m + n)), where m and n are the lengths of `num1` and `num2`
- Space: O(m + n)

## One array of places

Add every digit-by-digit product straight into its place. `num1[i] * num2[j]` lands at index
`i + j + 1` of a list of length `m + n`, and anything over 9 carries into `i + j`.

```python
class Solution:
    def multiply(self, num1: str, num2: str) -> str:
        places = [0] * (len(num1) + len(num2))
        for i in range(len(num1) - 1, -1, -1):
            for j in range(len(num2) - 1, -1, -1):
                total = places[i + j + 1] + int(num1[i]) * int(num2[j])
                places[i + j + 1] = total % 10
                places[i + j] += total // 10
        return "".join(map(str, places)).lstrip("0") or "0"
```

- Time: O(m · n)
- Space: O(m + n)
