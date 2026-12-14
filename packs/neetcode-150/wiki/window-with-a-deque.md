+++
title = "Window with a deque"
topics = ["Sliding Window"]
order = 3
problems = ["sliding-window-maximum"]
+++

To know the largest value of a moving window, keep a line of the values that can still become the
largest. A new value sends away every smaller one before it: they will leave the window sooner, so
they can no longer win.

![The largest value of each window of three, with the values that wait for their turn](visuals/block-maximum.json)

What waits is always sorted, the largest in front. So the answer is at the front, and what has to go
is at one of the two ends. A [deque](wiki:python-for-interviews#collections) is a list that is fast
at both.

## Use it when

- You need the largest or the smallest value of **every** window, fixed or variable.
- A rule uses both, such as "the largest minus the smallest is at most 5". Keep one line for each.

For a sum or a count, a [fixed window](wiki:fixed-window) with one number is enough. For the next
larger value of each item, with no window, use a [stack](wiki:monotonic-stack): it is this line with
one end.

## Template

The code in the animation is the whole answer for blocks of `k`. This class is the same line for any
window: call `push` when a value comes in and `pop` when one goes out.

```python
from collections import deque


class WindowMax:
    """The largest value of a window that moves forward."""

    def __init__(self):
        self.waiting = deque()  # values that never rise, the largest in front

    def push(self, x):
        while self.waiting and self.waiting[-1] < x:
            self.waiting.pop()
        self.waiting.append(x)

    def pop(self, x):
        """`x`, the oldest value of the window, goes out."""
        if self.waiting[0] == x:
            self.waiting.popleft()

    def largest(self):
        return self.waiting[0]
```

For the blocks of the animation, one value comes in at each step, and one goes out:

```python example
def largest_of_each(nums: list[int], k: int) -> list[int]:
    """The largest value of every block of `k`."""
    window, found = WindowMax(), []
    for i, x in enumerate(nums):
        window.push(x)
        if i >= k:
            window.pop(nums[i - k])
        if i >= k - 1:  # the first block is complete
            found.append(window.largest())
    return found


largest_of_each([6, 2, 4, 3, 5, 1], 3)  # [6, 4, 5, 5]
```

For the smallest value, turn `<` into `>`.

## Cost

**O(n) time.** One value may send many away, but each joins the line once and leaves it at most
once. Space is O(k): the line is never longer than the window.

## Common mistakes

- Keeping values and using `<=` in `push`. Two equal values must both wait, or the first `pop`
  removes the second one too. With indices, as in the animation, `<=` is fine.
- Looking at the back for the value that goes out. The oldest of those that wait is always in front.
- Reading an answer before the first window is full.
- Using a heap. It works, but values that left stay in it until they reach the top, and it is
  slower: O(n log n).
