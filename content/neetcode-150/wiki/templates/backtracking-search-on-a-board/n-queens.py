class Solution:
    def solveNQueens(self, n: int) -> list[list[str]]:
        return [["." * c + "Q" + "." * (n - c - 1) for c in cols] for cols in queens(n)]
