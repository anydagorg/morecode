## Recursion

If the last digit is below 9, raise it. Otherwise add one to the number formed by the other digits
and append a 0.

```python
class Solution:
    def plusOne(self, digits: list[int]) -> list[int]:
        if not digits:
            return [1]
        if digits[-1] < 9:
            return digits[:-1] + [digits[-1] + 1]
        return self.plusOne(digits[:-1]) + [0]
```

- Time: O(n²) here, because of the slicing
- Space: O(n²) for the slices

## One pass from the right

Walk from the last digit. The first digit that is not 9 absorbs the carry, and everything after it
has already been set to 0. If there is none, the answer is 1 followed by zeros.

```python
class Solution:
    def plusOne(self, digits: list[int]) -> list[int]:
        result = digits.copy()
        for i in range(len(result) - 1, -1, -1):
            if result[i] < 9:
                result[i] += 1
                return result
            result[i] = 0
        return [1] + result
```

- Time: O(n)
- Space: O(n) for the returned list
