## Recursion

Try every word that matches at position `i`, and continue after it. Without remembering failures,
strings such as `"aaaa…ab"` make this take exponential time.

```python
class Solution:
    def wordBreak(self, s: str, wordDict: list[str]) -> bool:
        def cut_from(i: int) -> bool:
            if i == len(s):
                return True
            return any(s.startswith(w, i) and cut_from(i + len(w)) for w in wordDict)

        return cut_from(0)
```

- Time: exponential
- Space: O(n)

## Memoization

Whether the rest of the string from `i` can be cut never changes, so cache it.

```python
from functools import cache


class Solution:
    def wordBreak(self, s: str, wordDict: list[str]) -> bool:
        @cache
        def cut_from(i: int) -> bool:
            if i == len(s):
                return True
            return any(s.startswith(w, i) and cut_from(i + len(w)) for w in wordDict)

        return cut_from(0)
```

- Time: O(n · m · t) for `m` words of length up to `t`
- Space: O(n)

## Bottom-up over prefixes

Mark which prefixes can be cut. Only the last `t` positions can be where a final word starts, and a
set answers whether that piece is a word, so the number of words no longer matters.

```python
class Solution:
    def wordBreak(self, s: str, wordDict: list[str]) -> bool:
        words = set(wordDict)
        longest = max(map(len, words))
        cut = [True] + [False] * len(s)
        for end in range(1, len(s) + 1):
            for start in range(max(0, end - longest), end):
                if cut[start] and s[start:end] in words:
                    cut[end] = True
                    break
        return cut[-1]
```

- Time: O(n · t²), plus O(m · t) to build the set
- Space: O(n + m · t)
