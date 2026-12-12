## Sorting

Anagrams become the same string once their letters are sorted.

```python
class Solution:
    def isAnagram(self, s: str, t: str) -> bool:
        return sorted(s) == sorted(t)
```

- Time: O(n log n + m log m), where `n` and `m` are the lengths of `s` and `t`
- Space: O(n + m) for the sorted copies

## Hash map

Strings of different lengths cannot be anagrams. Otherwise count the letters of both and compare
the two counts.

```python
class Solution:
    def isAnagram(self, s: str, t: str) -> bool:
        if len(s) != len(t):
            return False
        count_s: dict[str, int] = {}
        count_t: dict[str, int] = {}
        for a, b in zip(s, t):
            count_s[a] = count_s.get(a, 0) + 1
            count_t[b] = count_t.get(b, 0) + 1
        return count_s == count_t
```

`collections.Counter` says the same in one line: `Counter(s) == Counter(t)`.

- Time: O(n + m)
- Space: O(1), since there are at most 26 different letters

## Array of 26 counters

With only lowercase letters, one array is enough: add for each letter of `s`, subtract for each
letter of `t`, and every counter must end at zero.

```python
class Solution:
    def isAnagram(self, s: str, t: str) -> bool:
        if len(s) != len(t):
            return False
        count = [0] * 26
        for a, b in zip(s, t):
            count[ord(a) - ord("a")] += 1
            count[ord(b) - ord("a")] -= 1
        return not any(count)
```

- Time: O(n + m)
- Space: O(1)
