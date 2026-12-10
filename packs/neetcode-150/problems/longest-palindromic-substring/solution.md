## Brute force

Try every substring, and keep the longest one that equals its reverse.

```python
class Solution:
    def longestPalindrome(self, s: str) -> str:
        best = ""
        for i in range(len(s)):
            for j in range(i + len(best) + 1, len(s) + 1):
                if s[i:j] == s[i:j][::-1]:
                    best = s[i:j]
        return best
```

- Time: O(n³)
- Space: O(n)

## Dynamic programming

`s[i..j]` is a palindrome when its two ends are equal and what lies between them is a palindrome.
Fill a table for `i` from right to left, so the inner entry is always ready.

```python
class Solution:
    def longestPalindrome(self, s: str) -> str:
        n = len(s)
        pal = [[False] * n for _ in range(n)]
        start, length = 0, 0
        for i in range(n - 1, -1, -1):
            for j in range(i, n):
                if s[i] == s[j] and (j - i < 2 or pal[i + 1][j - 1]):
                    pal[i][j] = True
                    if j - i + 1 > length:
                        start, length = i, j - i + 1
        return s[start : start + length]
```

- Time: O(n²)
- Space: O(n²)

## Expand around each centre

Instead of storing a table, grow each palindrome outwards from its centre. There are `2n - 1`
centres: every character, and every gap between two characters.

```python
class Solution:
    def longestPalindrome(self, s: str) -> str:
        start, length = 0, 1
        for centre in range(len(s)):
            for left, right in ((centre, centre), (centre, centre + 1)):
                while left >= 0 and right < len(s) and s[left] == s[right]:
                    left -= 1
                    right += 1
                if right - left - 1 > length:
                    start, length = left + 1, right - left - 1
        return s[start : start + length]
```

- Time: O(n²)
- Space: O(1)

## Manacher's algorithm

Put a separator between all characters, so every palindrome has an odd length. While scanning,
remember the palindrome that reaches furthest right: a centre inside it can start from the radius
of its mirror image, so no character is compared again from scratch. This goes beyond what an
interview usually asks for.

```python
class Solution:
    def longestPalindrome(self, s: str) -> str:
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
        size, mid = max((r, i) for i, r in enumerate(radius))
        start = (mid - size) // 2
        return s[start : start + size]
```

- Time: O(n)
- Space: O(n)
