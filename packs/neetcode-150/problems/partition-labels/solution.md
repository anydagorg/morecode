## Check every cut

A cut after position `i` is allowed when the letters on its two sides have nothing in common. Test
each cut by building both sets of letters, and cut everywhere it is allowed.

```python
class Solution:
    def partitionLabels(self, s: str) -> list[int]:
        sizes: list[int] = []
        start = 0
        for i in range(len(s)):
            if not set(s[: i + 1]) & set(s[i + 1 :]):
                sizes.append(i + 1 - start)
                start = i + 1
        return sizes
```

- Time: O(n²)
- Space: O(n)

## Last occurrences

A piece that holds a letter must reach that letter's last position. Note those positions first,
then scan, stretching the end of the current piece to cover each letter met. Reaching the end
means every letter inside is finished, so cut there; cutting as early as possible gives the most
pieces.

```python
class Solution:
    def partitionLabels(self, s: str) -> list[int]:
        last = {c: i for i, c in enumerate(s)}
        sizes: list[int] = []
        start = end = 0
        for i, c in enumerate(s):
            end = max(end, last[c])
            if i == end:
                sizes.append(end - start + 1)
                start = i + 1
        return sizes
```

- Time: O(n)
- Space: O(1), since there are at most 26 letters (not counting the answer)
