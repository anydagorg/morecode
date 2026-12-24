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

## What does your problem ask?

![A bracket joined to its partner, a value to the next larger one, and two numbers to their operator](visuals/stack-which-question.json)

- Whether things open and close in the right order, or all the ways they can:
  [Matching pairs](wiki:stack-matching-pairs)
- The next larger or smaller value of every item, or how far something reaches:
  [Monotonic stack](wiki:monotonic-stack)
- The value of a formula: [Evaluating expressions](wiki:evaluating-expressions)

> **More detail.**
>
> A bracket waits for its closing one, a value for a larger one, and a number for its operator. The
> `-` in the drawing stands for its result, `3`, which waits like any other number.
>
> When the one that came **first** must go first, you need a
> [deque](wiki:python-for-interviews#collections).

## Why it is fast

The next one settled is always the top, so there is nothing to search. Each item goes on once and
comes off at most once: **O(n) time**, and up to O(n) space.

> **More detail.**
>
> The time is O(n) even where a loop takes off several items at a time.

## In the code

- A list is the stack: `stack.append(x)` puts on, `stack.pop()` takes off, `stack[-1]` is the top.
- Ask `if stack` before you look. An empty one has no top.
- Look at what is left at the end. Those items were never settled.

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

> **More detail.**
>
> Putting on, taking off and looking at the top are all O(1).

## A note on each item

What lies under an item can't change for as long as the item is there. So you can write a fact about
all of it on the item itself. Here that is the smallest value so far:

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

> **More detail.**
>
> One variable for the smallest is not enough. When that value is taken off, you would have to search
> for the one before it. Here the item below still knows.
