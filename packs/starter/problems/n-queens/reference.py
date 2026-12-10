class Solution:
    def solveNQueens(self, n: int) -> list[list[str]]:
        columns: set[int] = set()
        down: set[int] = set()  # r - c
        up: set[int] = set()  # r + c
        board = [["."] * n for _ in range(n)]
        found: list[list[str]] = []

        def place(r: int) -> None:
            if r == n:
                found.append(["".join(row) for row in board])
                return
            for c in range(n):
                if c in columns or r - c in down or r + c in up:
                    continue
                columns.add(c)
                down.add(r - c)
                up.add(r + c)
                board[r][c] = "Q"
                place(r + 1)
                columns.remove(c)
                down.remove(r - c)
                up.remove(r + c)
                board[r][c] = "."

        place(0)
        return found
