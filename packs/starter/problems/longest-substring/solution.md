## Brute force

From every start, extend while the characters stay distinct, keeping a set of those seen.

- Time: O(n²)
- Space: O(m), `m` the number of distinct characters

## Sliding window

Grow the window one character at a time. If the new character is already inside, shrink from the left
until it is gone, then add it. Each character enters and leaves the window at most once.

```python
class Solution:
    def lengthOfLongestSubstring(self, s: str) -> int:
        window: set[str] = set()
        left = best = 0
        for right, c in enumerate(s):
            while c in window:
                window.remove(s[left])
                left += 1
            window.add(c)
            best = max(best, right - left + 1)
        return best
```

- Time: O(n)
- Space: O(m)

A variant stores each character's last position and jumps `left` straight past it, instead of
removing one by one.
