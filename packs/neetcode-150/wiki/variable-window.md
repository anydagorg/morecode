+++
title = "Variable window"
topics = ["Sliding Window"]
order = 2
problems = [
  "best-time-to-buy-and-sell-stock",
  "longest-substring",
  "longest-repeating-character-replacement",
  "minimum-window-substring",
]
+++

Grow the window on the right. When it breaks the rule, shrink it from the left until the rule holds
again.

![Finding the longest stretch of abcbad in which no letter repeats](visuals/longest-window.json)

It never has to step back. When a window breaks the rule, every wider one that starts at the same
place breaks it too, so that start is finished and `left` can move on for good.

## Use it when

- The question asks for the longest or the shortest **substring or subarray** that follows a rule.
- Adding an item can only push one way, and removing one pushes back. For the longest window that is
  towards breaking the rule, for the shortest towards meeting it.
- You can keep what the rule needs, such as counts, up to date as items come and go.

For sums with negative numbers, use [prefix sums](wiki:prefix-sums). When the width is given,
use a [fixed window](wiki:fixed-window).

## Template

`is_valid` is the rule of your problem, asked about the counts in the window.

```python
from collections import Counter


def drop(window: Counter, x) -> None:
    window[x] -= 1
    if not window[x]:
        del window[x]  # so that len(window) is the number of different items


def longest_valid(items, is_valid) -> int:
    """The length of the longest stretch that is valid."""
    window = Counter()
    left = best = 0
    for right, x in enumerate(items):
        window[x] += 1
        while not is_valid(window):  # shrink until the rule holds
            drop(window, items[left])
            left += 1
        best = max(best, right - left + 1)
    return best


def shortest_valid(items, is_valid) -> tuple[int, int] | None:
    """The first and last index of the shortest stretch that is valid."""
    window = Counter()
    left = 0
    best = None
    for right, x in enumerate(items):
        window[x] += 1
        while is_valid(window):  # shrink for as long as the rule holds
            if best is None or right - left < best[1] - best[0]:
                best = (left, right)
            drop(window, items[left])
            left += 1
    return best
```

In the animation no letter may repeat. So there are as many different letters as letters:

```python example
def no_repeat(window: Counter) -> bool:
    return len(window) == window.total()


longest_valid("abcbad", no_repeat)  # 4: cbad
```

The two loops are mirrors. The **longest** shrinks while the window is invalid, and measures after
the loop. The **shortest** shrinks while it is valid, and measures inside the loop.

An empty window must pass the rule in the first and fail it in the second, or `left` runs past
`right`.

In *Best Time to Buy and Sell Stock* the window jumps instead. On a day cheaper than the day at
`left`, `left` moves straight to it: buying there beats every earlier day.

## Cost

**O(n) time** when `is_valid` takes a fixed time. There are two loops, but each item enters once and
leaves at most once. Space is what the window holds.

## Common mistakes

- `if` where you need `while`. In the animation, the second `b` needs two removals.
- A length of `right - left` instead of `right - left + 1`.
- Leaving letters with a count of 0 behind, and then reading `len(window)` as the number of
  different letters.
- Building the counts again from the whole window at every step, which is O(n²).
