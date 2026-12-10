## Bit by bit

Do the school method on 32 positions: the result bit is the XOR of the two bits and the carry, and
there is a new carry when at least two of the three are 1. A result with bit 31 set stands for a
negative number in two's complement.

```python
class Solution:
    def getSum(self, a: int, b: int) -> int:
        result = carry = 0
        for i in range(32):
            x = (a >> i) & 1
            y = (b >> i) & 1
            result |= (x ^ y ^ carry) << i
            carry = (x & y) | (carry & (x ^ y))
        return result if result <= 0x7FFFFFFF else ~(result ^ 0xFFFFFFFF)
```

- Time: O(1), 32 steps
- Space: O(1)

## All carries at once

`a ^ b` adds every position while ignoring carries, and `(a & b) << 1` is exactly what was ignored.
Their total equals `a + b`, so replace the pair and repeat until the carry is 0. The mask keeps the
values to 32 bits; without it, a carry in a negative sum would move left forever.

```python
class Solution:
    def getSum(self, a: int, b: int) -> int:
        mask = 0xFFFFFFFF
        a &= mask
        b &= mask
        while b:
            a, b = a ^ b, ((a & b) << 1) & mask
        return a if a <= 0x7FFFFFFF else ~(a ^ mask)
```

- Time: O(1), at most 32 rounds
- Space: O(1)
