class Solution:
    def swimInWater(self, grid: list[list[int]]) -> int:
        n = len(grid)

        def beside(cell):
            r, c = cell
            for i, j in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
                if 0 <= i < n and 0 <= j < n:
                    yield (i, j), grid[i][j]

        return max(grid[0][0], cheapest((0, 0), beside, join=max)[n - 1, n - 1])
