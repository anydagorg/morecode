## Brute force

Try every substring and count the ones that equal their reverse.

```python
class Solution:
    def countSubstrings(self, s: str) -> int:
        n = len(s)
        return sum(
            s[i:j] == s[i:j][::-1] for i in range(n) for j in range(i + 1, n + 1)
        )
```

- Time: O(n³)
- Space: O(n)

## Dynamic programming

`s[i..j]` is a palindrome when its two ends are equal and what lies between them is a palindrome.
Fill the table for `i` from right to left and count the `True` entries.

```python
class Solution:
    def countSubstrings(self, s: str) -> int:
        n = len(s)
        pal = [[False] * n for _ in range(n)]
        count = 0
        for i in range(n - 1, -1, -1):
            for j in range(i, n):
                if s[i] == s[j] and (j - i < 2 or pal[i + 1][j - 1]):
                    pal[i][j] = True
                    count += 1
        return count
```

- Time: O(n²)
- Space: O(n²)

## Expand around each centre

Grow outwards from each of the `2n - 1` centres (every character and every gap). Each time the two
ends match, one more palindrome has been found.

```python
class Solution:
    def countSubstrings(self, s: str) -> int:
        count = 0
        for centre in range(len(s)):
            for left, right in ((centre, centre), (centre, centre + 1)):
                while left >= 0 and right < len(s) and s[left] == s[right]:
                    count += 1
                    left -= 1
                    right += 1
        return count
```

- Time: O(n²)
- Space: O(1)

## Manacher's algorithm

Put a separator between all characters, so every palindrome has an odd length, and reuse the radius
of the mirrored centre inside the palindrome that reaches furthest right. A centre of radius `r`
stands for `(r + 1) // 2` palindromes of `s`. This goes beyond what an interview usually asks for.

```python
class Solution:
    def countSubstrings(self, s: str) -> int:
        t = "#" + "#".join(s) + "#"
        radius = [0] * len(t)
        centre, edge = 0, 0
        for i in range(len(t)):
            if i < edge:
                radius[i] = min(edge - i, radius[2 * centre - i])
            while (
                i - radius[i] > 0
                and i + radius[i] + 1 < len(t)
                and t[i - radius[i] - 1] == t[i + radius[i] + 1]
            ):
                radius[i] += 1
            if i + radius[i] > edge:
                centre, edge = i, i + radius[i]
        return sum((r + 1) // 2 for r in radius)
```

- Time: O(n)
- Space: O(n)
