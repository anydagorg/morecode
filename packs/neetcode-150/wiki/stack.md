+++
title = "Stack"
topics = ["Stack"]
overview = "Last on, first off"
problems = [
  "valid-parentheses",
  "min-stack",
  "evaluate-reverse-polish-notation",
  "daily-temperatures",
  "car-fleet",
  "generate-parentheses",
  "largest-rectangle-in-histogram",
]
+++

The last thing put on a stack is the first one taken off. Use it when things have to **wait**, and
the one that came last is settled first.

![Three stacks: open brackets, numbers without a larger one, and numbers for an operator](visuals/what-waits.json)

## What does your problem ask?

- Whether things open and close in the right order, or all the ways they can:
  [Matching pairs](wiki:stack-matching-pairs)
- The next larger or smaller value for every item, or how far something reaches:
  [Monotonic stack](wiki:monotonic-stack)
- The value of a formula: [Evaluating expressions](wiki:evaluating-expressions)

## In the code

A list is the stack. `stack.append(x)` puts on, `stack.pop()` takes off, `stack[-1]` looks at the
top. All three are O(1). Ask `if stack` before you look: an empty one has no top. And look at what
is left at the end, as those items were never settled.

These are the brackets of the drawing:

```python example
waiting = []
for sign in "([]{":
    if sign in "([{":
        waiting.append(sign)  # waits until it is closed
    else:
        waiting.pop()  # closes the one that came last

waiting  # ["(", "{"]: still open
```

When the one that came **first** must go first, you need a
[deque](wiki:python-for-interviews#collections).

## A note on each item

What lies under an item can't change for as long as the item is there. So you can write a fact about
all of it on the item itself. Here that fact is the smallest value so far:

```python
class StackWithSmallest:
    def __init__(self):
        self.items = []  # each with the smallest value up to it

    def push(self, x):
        smallest = min(x, self.items[-1][1]) if self.items else x
        self.items.append((x, smallest))

    def pop(self):
        return self.items.pop()[0]

    def top(self):
        return self.items[-1][0]

    def smallest(self):
        return self.items[-1][1]
```

One variable for the smallest is not enough. When that value is taken off, you would have to search
for the one before it. Here the item below still knows.

## Cost

Each item goes on once and comes off at most once, so a whole run is **O(n) time**, even where a
loop takes off several at a time. The stack takes up to O(n) space.
