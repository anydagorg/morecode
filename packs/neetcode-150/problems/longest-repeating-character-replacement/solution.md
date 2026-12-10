## Brute force

From every starting position, extend to the right while counting letters. A stretch works when its
length minus its largest count is at most `k`.

```python
class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        best = 0
        for i in range(len(s)):
            counts: dict[str, int] = {}
            most = 0
            for j in range(i, len(s)):
                counts[s[j]] = counts.get(s[j], 0) + 1
                most = max(most, counts[s[j]])
                if j - i + 1 - most <= k:
                    best = max(best, j - i + 1)
        return best
```

- Time: O(n²)
- Space: O(1), as there are at most 26 letters

## A window per letter

Decide first which letter the stretch will be made of. Then find the longest window holding at
most `k` other characters, and repeat for each letter that occurs in `s`.

```python
class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        best = 0
        for letter in set(s):
            left = others = 0
            for right, c in enumerate(s):
                others += c != letter
                while others > k:
                    others -= s[left] != letter
                    left += 1
                best = max(best, right - left + 1)
        return best
```

- Time: O(26 · n)
- Space: O(1)

## One window

A single window can track all counts at once, along with `most`, the highest count it has ever
reached. When the window needs more than `k` changes it slides right without growing. `most` is
never lowered: a stale value cannot make the answer too large, because the window only grows when
a count actually exceeds it.

```python
class Solution:
    def characterReplacement(self, s: str, k: int) -> int:
        counts: dict[str, int] = {}
        left = most = 0
        for right, c in enumerate(s):
            counts[c] = counts.get(c, 0) + 1
            most = max(most, counts[c])
            if right - left + 1 - most > k:
                counts[s[left]] -= 1
                left += 1
        return len(s) - left
```

- Time: O(n)
- Space: O(1)
