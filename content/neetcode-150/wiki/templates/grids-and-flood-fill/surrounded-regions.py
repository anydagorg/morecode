class Solution:
    def solve(self, board: list[list[str]]) -> None:
        rows, cols = len(board), len(board[0])
        cells = [(r, c) for r in range(rows) for c in range(cols) if board[r][c] == "O"]
        edge = [(r, c) for r, c in cells if r in (0, rows - 1) or c in (0, cols - 1)]
        open_cells = flood(
            edge, lambda cell: [(r, c) for r, c in sides(board, *cell) if board[r][c] == "O"]
        )
        for r, c in cells:
            if (r, c) not in open_cells:
                board[r][c] = "X"
