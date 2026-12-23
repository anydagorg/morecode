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

## Why it never steps back

![A broken window stays broken when it grows, so the start has to move](visuals/window-never-back.json)

A start whose window is broken is finished. `left` moves on for good, so each item comes in once and
leaves at most once: **O(n) time**. The space is what the window holds.

## Use it when

- The question asks for the longest or the shortest **substring or subarray** that follows a rule.
- Adding an item only pushes one way, and removing one pushes back.
- You can keep what the rule needs, such as counts, up to date as you go.

> **More detail.**
>
> For sums with negative numbers, use [prefix sums](wiki:prefix-sums). When the width
> is given, use a [fixed window](wiki:fixed-window).
>
> In *Best Time to Buy and Sell Stock* the window jumps instead. On a day cheaper than the day at
> `left`, `left` moves straight to it: buying there beats every earlier day.
>
> For the longest window, adding an item pushes towards breaking the rule. For the shortest, it
> pushes towards meeting it.
>
> There are two loops, and the time is still O(n), as long as `is_valid` takes a fixed time.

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
```

In the animation no letter may repeat. So there are as many different letters as letters:

```python example
def no_repeat(window: Counter) -> bool:
    return len(window) == window.total()


longest_valid("abcbad", no_repeat)  # 4: cbad
```

> **More detail.**
>
> **The shortest window** is the mirror. Shrink while the window is **valid**, and
> measure inside the loop. An empty window must pass the rule for the longest and fail it for the
> shortest, or `left` runs past `right`.
>
> ```python
> def shortest_valid(items, is_valid) -> tuple[int, int] | None:
>     """The first and last index of the shortest stretch that is valid."""
>     window = Counter()
>     left = 0
>     best = None
>     for right, x in enumerate(items):
>         window[x] += 1
>         while is_valid(window):  # shrink for as long as the rule holds
>             if best is None or right - left < best[1] - best[0]:
>                 best = (left, right)
>             drop(window, items[left])
>             left += 1
>     return best
> ```

## Common mistakes

![One letter leaving, and letters leaving until the rule holds](visuals/window-if-while.json)

- `right - left` is one short. The length is `right - left + 1`.
- A count of 0 left behind makes `len(window)` too large.
- Counting the whole window again at every step is O(n²).
