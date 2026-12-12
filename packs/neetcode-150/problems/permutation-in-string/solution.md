## Sort every window

Take every substring of `s2` as long as `s1`, sort it, and compare it with the sorted `s1`.

```python
class Solution:
    def checkInclusion(self, s1: str, s2: str) -> bool:
        need = sorted(s1)
        size = len(s1)
        return any(sorted(s2[i : i + size]) == need for i in range(len(s2) - size + 1))
```

- Time: O(n · m log m), where `m = len(s1)` and `n = len(s2)`
- Space: O(m)

## Sliding window of counts

Count the letters of `s1` once. Keep the counts of the last `len(s1)` characters of `s2`: add the
entering letter, remove the leaving one, and compare the two lists of 26 counts.

```python
class Solution:
    def checkInclusion(self, s1: str, s2: str) -> bool:
        need = [0] * 26
        window = [0] * 26
        for c in s1:
            need[ord(c) - ord("a")] += 1
        for i, c in enumerate(s2):
            window[ord(c) - ord("a")] += 1
            if i >= len(s1):
                window[ord(s2[i - len(s1)]) - ord("a")] -= 1
            if window == need:
                return True
        return False
```

- Time: O(26 · n + m)
- Space: O(1), two lists of 26 counts

## Count the missing letters

Instead of comparing 26 counts at each step, keep one number: how many characters of `s1` the window
still lacks. `balance[c]` says how many more `c` the window needs, and goes negative for surplus
letters. When nothing is missing, the window is a rearrangement of `s1`.

```python
from collections import Counter


class Solution:
    def checkInclusion(self, s1: str, s2: str) -> bool:
        balance = Counter(s1)
        missing = len(s1)
        for i, c in enumerate(s2):
            if balance[c] > 0:
                missing -= 1
            balance[c] -= 1
            if i >= len(s1):
                left = s2[i - len(s1)]
                if balance[left] >= 0:
                    missing += 1
                balance[left] += 1
            if missing == 0:
                return True
        return False
```

- Time: O(n + m)
- Space: O(1)
