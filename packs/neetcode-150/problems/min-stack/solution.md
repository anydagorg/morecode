## Search on Demand

A list is already a stack, so `getMin` can just look at everything in it. The other methods take
constant time, but this one does not meet the goal.

```python
class MinStack:
    def __init__(self):
        self.stack = []

    def push(self, val: int) -> None:
        self.stack.append(val)

    def pop(self) -> None:
        self.stack.pop()

    def top(self) -> int:
        return self.stack[-1]

    def getMin(self) -> int:
        return min(self.stack)
```

- Time: O(n) for `getMin`, O(1) for the rest
- Space: O(n)

## Two Stacks

Nothing below a value changes while it is on the stack, so the smallest value up to that height can
be stored when it is pushed. A second list holds these running minimums, and popping removes one
entry from each.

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

- Time: O(1) per call
- Space: O(n)

## One Stack of Differences

One list is enough if it stores how each value compares with the minimum that was current before
it: `val - smallest`. A negative entry means the value became the new minimum, and the old one can
be recovered from it when it is popped.

```python
class MinStack:
    def __init__(self):
        self.diffs = []
        self.smallest = 0

    def push(self, val: int) -> None:
        if not self.diffs:
            self.smallest = val
        self.diffs.append(val - self.smallest)
        self.smallest = min(self.smallest, val)

    def pop(self) -> None:
        diff = self.diffs.pop()
        if diff < 0:
            self.smallest -= diff

    def top(self) -> int:
        return self.smallest + max(self.diffs[-1], 0)

    def getMin(self) -> int:
        return self.smallest
```

- Time: O(1) per call
- Space: O(n), with one number per value
