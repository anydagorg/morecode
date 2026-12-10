class Solution:
    def longestIncreasingPath(self, matrix: list[list[int]]) -> int:
        rows, cols = len(matrix), len(matrix[0])
        # best[r][c]: the longest walk starting at (r, c), or 0 while unknown.
        best = [[0] * cols for _ in range(rows)]

        def dfs(r: int, c: int) -> int:
            if best[r][c]:
                return best[r][c]
            length = 1
            for x, y in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                if 0 <= x < rows and 0 <= y < cols and matrix[x][y] > matrix[r][c]:
                    length = max(length, 1 + dfs(x, y))
            best[r][c] = length
            return length

        return max(dfs(r, c) for r in range(rows) for c in range(cols))
