+++
title = "Sliding window"
topics = ["Sliding Window"]
overview = "A frame moves over a row"
problems = [
  "best-time-to-buy-and-sell-stock",
  "longest-substring",
  "longest-repeating-character-replacement",
  "permutation-in-string",
  "minimum-window-substring",
  "sliding-window-maximum",
]
+++

Keep one stretch of neighbours in view and move it along the row. Update what you know as items come
and go, instead of counting again.

## What does your problem ask?

![Three kinds of window on the same row](visuals/which-window.json)

- Every block of `k` neighbours: [Fixed window](wiki:fixed-window)
- The longest or the shortest stretch that follows a rule: [Variable window](wiki:variable-window)
- The largest or the smallest value of every window: [Window with a deque](wiki:window-with-a-deque)

> **More detail.**
>
> "Stretch" goes by two names: a **substring** of a text, a **subarray** of a list. A
> *subsequence* may skip items, so a window can't find it: see [Subsequences](wiki:subsequences).

## Why it is fast

Each item comes in once and goes out at most once. That makes **O(n) time**, where checking every
stretch by itself is O(n²) or worse.

```python example
def longest_within(nums: list[int], limit: int) -> int:
    """The most neighbours with a sum of at most `limit`."""
    left = total = best = 0
    for right, x in enumerate(nums):
        total += x  # comes in
        while total > limit:
            total -= nums[left]  # goes out
            left += 1
        best = max(best, right - left + 1)
    return best


longest_within([1, 2, 1, 2, 3, 4, 1, 1], 6)  # 4: 1 + 2 + 1 + 2
```

> **More detail.**
>
> It is O(n) as long as each update is cheap. Checking every stretch by itself looks at the same
> items again and again.
>
> The example needs a list with no negative number: then a longer stretch never has a smaller sum.

## When it does not work

- The rule needs a direction: adding an item only pushes one way, removing one pushes back.
- "No letter twice" has one: another letter can only break it.
- Sums with negative numbers don't. Use [prefix sums](wiki:prefix-sums) there.

> **More detail.**
>
> Only the longest and the shortest kind needs such a rule. With negative numbers, the next number
> may make the sum larger or smaller.
