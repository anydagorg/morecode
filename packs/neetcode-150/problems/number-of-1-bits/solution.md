## Check every bit

Test each of the 32 positions with a mask that has a single 1 at that position.

```python
class Solution:
    def hammingWeight(self, n: int) -> int:
        return sum(1 for i in range(32) if n & (1 << i))
```

- Time: O(1), always 32 steps
- Space: O(1)

## Shift right

Add the lowest bit, drop it, and stop once the number is 0.

```python
class Solution:
    def hammingWeight(self, n: int) -> int:
        count = 0
        while n:
            count += n & 1
            n >>= 1
        return count
```

- Time: O(1), at most 32 steps
- Space: O(1)

## Clear the lowest 1

Subtracting 1 turns the lowest 1 of `n` into 0 and the zeros below it into ones. So `n & (n - 1)`
removes exactly that lowest 1, and the loop runs once per 1 bit.

```python
class Solution:
    def hammingWeight(self, n: int) -> int:
        count = 0
        while n:
            n &= n - 1
            count += 1
        return count
```

- Time: O(1), one step per 1 bit
- Space: O(1)

Python also has this built in: `n.bit_count()`.
