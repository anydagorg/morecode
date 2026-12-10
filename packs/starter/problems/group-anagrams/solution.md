## Sorting

Strings are anagrams exactly when their sorted letters are equal, so use `"".join(sorted(s))` as a
dictionary key and append each string to its group.

- Time: O(m · n log n) for `m` strings of length up to `n`
- Space: O(m · n)

## Letter counts

Counting letters is cheaper than sorting. Build a list of 26 counts per string, turn it into a tuple
(lists cannot be keys) and group by it.

```python
class Solution:
    def groupAnagrams(self, strs: list[str]) -> list[list[str]]:
        groups: dict[tuple[int, ...], list[str]] = {}
        for s in strs:
            count = [0] * 26
            for c in s:
                count[ord(c) - ord("a")] += 1
            groups.setdefault(tuple(count), []).append(s)
        return list(groups.values())
```

- Time: O(m · n)
- Space: O(m · n)
