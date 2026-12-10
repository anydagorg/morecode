## Count each number

For every `i`, clear its lowest 1 until nothing is left, counting the steps.

```python
class Solution:
    def countBits(self, n: int) -> list[int]:
        counts: list[int] = []
        for i in range(n + 1):
            ones = 0
            while i:
                i &= i - 1
                ones += 1
            counts.append(ones)
        return counts
```

- Time: O(n log n)
- Space: O(1) beyond the result

## Highest power of two

If `offset` is the largest power of two not above `i`, then `i` is that single bit plus the bits of
`i - offset`, which was counted earlier.

```python
class Solution:
    def countBits(self, n: int) -> list[int]:
        counts = [0] * (n + 1)
        offset = 1
        for i in range(1, n + 1):
            if offset * 2 == i:
                offset = i
            counts[i] = counts[i - offset] + 1
        return counts
```

- Time: O(n)
- Space: O(1) beyond the result

## Drop the lowest bit

`i >> 1` has the same bits as `i` except the lowest one, which is `i & 1`.

```python
class Solution:
    def countBits(self, n: int) -> list[int]:
        counts = [0] * (n + 1)
        for i in range(1, n + 1):
            counts[i] = counts[i >> 1] + (i & 1)
        return counts
```

- Time: O(n)
- Space: O(1) beyond the result
