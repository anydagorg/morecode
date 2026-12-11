## Two stacks

Keep the values in one stack and, in a second one, the minimum of the stack as it was after each
push. Both stacks grow and shrink together, so the minimum is always the top of the second.

```python
class MinStack:
    def __init__(self):
        self.stack = []
        self.mins = []

    def push(self, val: int) -> None:
        self.stack.append(val)
        self.mins.append(min(val, self.mins[-1]) if self.mins else val)

    def pop(self) -> None:
        self.stack.pop()
        self.mins.pop()

    def top(self) -> int:
        return self.stack[-1]

    def getMin(self) -> int:
        return self.mins[-1]
```

**Complexity:** O(1) time per call and O(n) space.
