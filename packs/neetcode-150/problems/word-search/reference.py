from collections import Counter


class Solution:
    def exist(self, board: list[list[str]], word: str) -> bool:
        rows, cols = len(board), len(board[0])
        available = Counter(letter for row in board for letter in row)
        if any(available[letter] < n for letter, n in Counter(word).items()):
            return False
        # A path can be walked backwards, so start from the rarer end.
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
