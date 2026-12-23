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

Keep one stretch of neighbours in view and move it along the row. Update what you know about it as
items come and go, instead of counting again from the start.

![Two kinds of window on the same row: one keeps its width, the other grows and shrinks](visuals/two-windows.json)

## What does your problem ask?

- Something about every block of `k` neighbours: [Fixed window](wiki:fixed-window)
- The longest or the shortest stretch that follows a rule: [Variable window](wiki:variable-window)
- The largest or the smallest value of every window: [Window with a deque](wiki:window-with-a-deque)

"Stretch" goes by two names: a **substring** of a text, a **subarray** of a list. A *subsequence*
may skip items, so a window can't find it: see [Subsequences](wiki:subsequences).

## Why it is fast

Checking every stretch by itself looks at the same items again and again, O(n²) or worse. A window
only moves forward: each item comes in once and goes out at most once. That makes **O(n) time**, as
long as each update is cheap.

Here no number is negative, and the rule is that the sum is at most `limit`:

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

## When it does not work

The longest and shortest kind needs a rule with a direction: adding an item only ever pushes the
window one way, and removing one pushes it back. "No letter twice" is such a rule, as another letter
can only break it.

Sums with negative numbers have no such rule: the next number may make the sum larger or smaller. Use [prefix
sums](wiki:prefix-sums) there.
