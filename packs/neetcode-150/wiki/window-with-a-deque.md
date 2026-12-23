+++
title = "Window with a deque"
topics = ["Sliding Window"]
order = 3
problems = ["sliding-window-maximum"]
+++

To know the largest value of a moving window, keep a line of those that can still become it. A
smaller value that came earlier can never be the largest again, so a new value sends it away.

![The largest value of each window of three, with the values that wait for their turn](visuals/block-maximum.json)

## Why the smaller ones can go

![Of two smaller values, the earlier one is finished and the later one waits](visuals/window-who-waits.json)

What waits is always sorted, so the largest is in front. Each value joins the line once and leaves
it at most once: **O(n) time**. The space is O(k), as the line is never longer than the window.

## Use it when

- You need the largest or the smallest value of **every** window, fixed or variable.
- A rule uses both, such as "the largest minus the smallest is at most 5". Keep one line for each.
- You can't undo an item: once the largest has left, you have to know the next one.

> **More detail.**
>
> For a sum or a count, a [fixed window](wiki:fixed-window) with one number is enough.
>
> For the next larger value of each item, with no window, use a [stack](wiki:monotonic-stack): it is
> this line with one end.

## Template

This class is the line, for any window. Call `push` when a value comes in and `pop` when one goes
out. A [deque](wiki:python-for-interviews#collections) is a list that is fast at both ends.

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

> **More detail.**
>
> The answer is at the front, and what has to go is at one of the two ends. That is why the line is a
> deque.
>
> One value may send many away. The time is still O(n), as each of them leaves only once.
>
> The code in the animation is the whole answer for blocks of `k`.

## Common mistakes

![Two equal values, of which one waits or both](visuals/window-equal-values.json)

- `<=` in `push` when the line holds values. With indices, as in the animation, `<=` is fine.
- Looking at the back for the value that goes out. The oldest of those that wait is always in front.
- Reading an answer before the first window is full.
- Using a heap. It works, but values that left stay in it until they reach the top: O(n log n).
