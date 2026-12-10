## Brute force

Try all `2^(n-1)` ways of cutting the string, and keep the ones whose pieces are all palindromes.
It checks many cuttings that were already ruined by their first piece.

- Time: O(n · 2^n)
- Space: O(n) besides the output

## Backtracking

Choose the first piece, then partition what is left. A piece that is not a palindrome is rejected
at once, which cuts off every cutting that starts with it.

```python
class Solution:
    def partition(self, s: str) -> list[list[str]]:
        result: list[list[str]] = []
        pieces: list[str] = []

        def backtrack(start: int) -> None:
            if start == len(s):
                result.append(pieces.copy())
                return
            for end in range(start + 1, len(s) + 1):
                piece = s[start:end]
                if piece == piece[::-1]:
                    pieces.append(piece)
                    backtrack(end)
                    pieces.pop()

        backtrack(0)
        return result
```

- Time: O(n · 2^n)
- Space: O(n) besides the output

## Backtracking with a palindrome table

The same substrings are tested again and again. `s[i:j + 1]` is a palindrome when its ends match
and what lies between them is one, so a table filled from the back answers each test in O(1).

```python
class Solution:
    def partition(self, s: str) -> list[list[str]]:
        n = len(s)
        palindrome = [[False] * n for _ in range(n)]
        for i in range(n - 1, -1, -1):
            for j in range(i, n):
                palindrome[i][j] = s[i] == s[j] and (j - i < 2 or palindrome[i + 1][j - 1])

        result: list[list[str]] = []
        pieces: list[str] = []

        def backtrack(start: int) -> None:
            if start == n:
                result.append(pieces.copy())
                return
            for j in range(start, n):
                if palindrome[start][j]:
                    pieces.append(s[start : j + 1])
                    backtrack(j + 1)
                    pieces.pop()

        backtrack(0)
        return result
```

- Time: O(n · 2^n)
- Space: O(n²) for the table
