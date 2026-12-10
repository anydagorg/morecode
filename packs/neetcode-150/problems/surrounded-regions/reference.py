class Solution:
    def solve(self, board: list[list[str]]) -> None:
        rows, cols = len(board), len(board[0])
        stack = [
            (r, c)
            for r in range(rows)
            for c in range(cols)
            if (r in (0, rows - 1) or c in (0, cols - 1)) and board[r][c] == "O"
        ]
        for r, c in stack:
            board[r][c] = "S"
        while stack:
            r, c = stack.pop()
            for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= y < rows and 0 <= x < cols and board[y][x] == "O":
                    board[y][x] = "S"
                    stack.append((y, x))
        for row in board:
            for c, cell in enumerate(row):
                row[c] = "O" if cell == "S" else "X"
