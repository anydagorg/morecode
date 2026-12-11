## Hash set

Follow the sequence and record each value. Reaching `1` means happy; meeting a recorded value means
the sequence is in a loop without `1`. The values quickly drop below a few hundred, so this ends.

```python
class Solution:
    def isHappy(self, n: int) -> bool:
        seen: set[int] = set()
        while n != 1 and n not in seen:
            seen.add(n)
            n = sum(int(d) ** 2 for d in str(n))
        return n == 1
```

- Time: O(log n)
- Space: O(log n)

## Slow and fast pointers

Floyd's cycle detection needs no set. Move one value a step at a time and another two steps at a
time; they must meet inside the loop. The number is happy exactly when they meet at `1`.

```python
class Solution:
    def isHappy(self, n: int) -> bool:
        def step(x: int) -> int:
            return sum(int(d) ** 2 for d in str(x))

        slow, fast = n, step(n)
        while slow != fast:
            slow = step(slow)
            fast = step(step(fast))
        return fast == 1
```

- Time: O(log n)
- Space: O(1) besides the digits of the current value
