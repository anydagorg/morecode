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

Keep a contiguous stretch `[left, right]` and a summary of what is in it. Grow it on the right,
shrink it from the left, and update the summary as elements come and go instead of recomputing it.

## Signals

- "Longest", "shortest" or "count of" **substrings or subarrays** with some property.
- A fixed length `k` is given, and something is asked about every block of `k`.
- Adding an element can only push the window towards breaking the rule, and removing one towards
  mending it. Without that (sums with negative numbers), use
  [prefix sums](wiki:arrays-and-hashing) instead.

## Template

```python
from collections import Counter


def longest_valid(items, is_valid) -> int:
    window: Counter = Counter()
    left = best = 0
    for right, x in enumerate(items):
        window[x] += 1
        while not is_valid(window):
            window[items[left]] -= 1
            if not window[items[left]]:
                del window[items[left]]
            left += 1
        best = max(best, right - left + 1)
    return best


def best_block_sum(nums: list[int], k: int) -> int:
    total = best = sum(nums[:k])
    for right in range(k, len(nums)):
        total += nums[right] - nums[right - k]
        best = max(best, total)
    return best
```

For the **shortest** valid window, flip the loop: shrink `while` the window is valid, and record
its length inside that loop.

## Cost

Each element enters and leaves once: **O(n) time** when `is_valid` is O(1) (or O(alphabet)), and
space for what the window holds.

## Common mistakes

- `if` where you need `while`: one removal may not be enough.
- A length of `right - left` instead of `right - left + 1`.
- Rebuilding the summary from `items[left:right + 1]` at every step, which is O(n²).
- Leaving zero counts behind and then using `len(window)` as the number of distinct items.

For the largest value of each window, keep a [deque](wiki:python-for-interviews#collections) of
indices whose values never increase.
