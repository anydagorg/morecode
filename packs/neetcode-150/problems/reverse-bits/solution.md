## Through a string

Format `n` as 32 binary digits, reverse the text and read it back as a base-2 number.

```python
class Solution:
    def reverseBits(self, n: int) -> int:
        return int(format(n, "032b")[::-1], 2)
```

- Time: O(1)
- Space: O(1), a string of 32 characters

## One bit at a time

Take the lowest bit of `n` and append it to the right of `result`. The first bit taken is pushed
furthest left. The loop must run 32 times, so the leading zeros of `n` become trailing zeros of the
answer.

```python
class Solution:
    def reverseBits(self, n: int) -> int:
        result = 0
        for _ in range(32):
            result = (result << 1) | (n & 1)
            n >>= 1
        return result
```

- Time: O(1), 32 steps
- Space: O(1)

## Swap halves

Swap the two 16-bit halves, then the bytes inside each half, then the nibbles, the pairs and finally
neighbouring bits. Masks let each step move all its groups at once, which helps when the function
is called very often.

```python
class Solution:
    def reverseBits(self, n: int) -> int:
        n = (n >> 16) | ((n & 0x0000FFFF) << 16)
        n = ((n & 0xFF00FF00) >> 8) | ((n & 0x00FF00FF) << 8)
        n = ((n & 0xF0F0F0F0) >> 4) | ((n & 0x0F0F0F0F) << 4)
        n = ((n & 0xCCCCCCCC) >> 2) | ((n & 0x33333333) << 2)
        n = ((n & 0xAAAAAAAA) >> 1) | ((n & 0x55555555) << 1)
        return n
```

- Time: O(1), five steps
- Space: O(1)
