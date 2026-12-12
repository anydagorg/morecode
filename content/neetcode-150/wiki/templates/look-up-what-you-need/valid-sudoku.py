class Solution:
    def isValidSudoku(self, board: list[list[str]]) -> bool:
        return all_different(
            key
            for r, row in enumerate(board)
            for c, digit in enumerate(row)
            if digit != "."
            for key in (("row", r, digit), ("column", c, digit), ("box", r // 3, c // 3, digit))
        )
