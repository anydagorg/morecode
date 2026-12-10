## Backtracking with a path set

From each cell, search for `word[0]`, then for `word[1]` among its neighbours, and so on. Keep the
cells of the current path in a set so none is used twice, and remove a cell when the search backs
out of it.

```python
class Solution:
    def exist(self, board: list[list[str]], word: str) -> bool:
        rows, cols = len(board), len(board[0])
        path: set[tuple[int, int]] = set()

        def trace(r: int, c: int, i: int) -> bool:
            if i == len(word):
                return True
            if not (0 <= r < rows and 0 <= c < cols):
                return False
            if board[r][c] != word[i] or (r, c) in path:
                return False
            path.add((r, c))
            found = (
                trace(r + 1, c, i + 1)
                or trace(r - 1, c, i + 1)
                or trace(r, c + 1, i + 1)
                or trace(r, c - 1, i + 1)
            )
            path.remove((r, c))
            return found

        return any(trace(r, c, 0) for r in range(rows) for c in range(cols))
```

- Time: O(m · n · 3^L), where `L` is the length of `word`
- Space: O(L)

## Marking the grid, with pruning

The grid itself can record the path: overwrite a cell with a character that matches nothing, and
restore it on the way back. Two checks help in practice. If the grid does not have enough of some
letter, the answer is `False` at once. And since a path can be read in both directions, searching
for the reversed word is better when its first letter is the rarer one.

```python
from collections import Counter


class Solution:
    def exist(self, board: list[list[str]], word: str) -> bool:
        rows, cols = len(board), len(board[0])
        available = Counter(letter for row in board for letter in row)
        if any(available[letter] < n for letter, n in Counter(word).items()):
            return False
        if available[word[0]] > available[word[-1]]:
            word = word[::-1]

        def trace(r: int, c: int, i: int) -> bool:
            if not (0 <= r < rows and 0 <= c < cols) or board[r][c] != word[i]:
                return False
            if i == len(word) - 1:
                return True
            board[r][c] = "#"
            found = (
                trace(r + 1, c, i + 1)
                or trace(r - 1, c, i + 1)
                or trace(r, c + 1, i + 1)
                or trace(r, c - 1, i + 1)
            )
            board[r][c] = word[i]
            return found

        return any(trace(r, c, 0) for r in range(rows) for c in range(cols))
```

- Time: O(m · n · 3^L) in the worst case
- Space: O(L) for the recursion
