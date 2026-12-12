class Solution:
    def maxAreaOfIsland(self, grid: list[list[int]]) -> int:
        seen, largest = set(), 0
        for r, row in enumerate(grid):
            for c, land in enumerate(row):
                if land and (r, c) not in seen:
                    area = flood(
                        [(r, c)],
                        lambda cell: [(i, j) for i, j in sides(grid, *cell) if grid[i][j]],
                    )
                    seen |= area
                    largest = max(largest, len(area))
        return largest
