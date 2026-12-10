## Brute force

From every starting position, extend to the right until the substring covers `t`, and keep the
shortest one found.

```python
from collections import Counter


class Solution:
    def minWindow(self, s: str, t: str) -> str:
        need = Counter(t)
        best = ""
        for i in range(len(s)):
            have: Counter[str] = Counter()
            for j in range(i, len(s)):
                have[s[j]] += 1
                if need <= have:
                    if not best or j - i + 1 < len(best):
                        best = s[i : j + 1]
                    break
        return best
```

- Time: O(n² · u + m), where `n` and `m` are the lengths of `s` and `t`, and `u` is the number of
  different characters
- Space: O(u)

## Sliding window

Grow the window on the right until it covers `t`, then shrink it from the left while it still
does, recording the shortest. Each end only moves forwards.

`need[c]` is how many more `c`s the window wants; it goes negative when the window has spares.
`missing` is the total still wanted, so checking whether the window covers `t` costs O(1).

```python
from collections import Counter


class Solution:
    def minWindow(self, s: str, t: str) -> str:
        need = Counter(t)
        missing = len(t)
        left = start = 0
        length = len(s) + 1
        for right, c in enumerate(s):
            if need[c] > 0:
                missing -= 1
            need[c] -= 1
            while not missing:
                if right - left + 1 < length:
                    start, length = left, right - left + 1
                need[s[left]] += 1
                if need[s[left]] > 0:
                    missing += 1
                left += 1
        return s[start : start + length] if length <= len(s) else ""
```

Remember the window's start and length, and cut the substring out only once at the end.

- Time: O(n + m)
- Space: O(u)
