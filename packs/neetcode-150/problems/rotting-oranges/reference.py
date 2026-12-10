class Solution:
    def orangesRotting(self, grid: list[list[int]]) -> int:
        rows, cols = len(grid), len(grid[0])
        frontier = [(r, c) for r in range(rows) for c in range(cols) if grid[r][c] == 2]
        fresh = sum(row.count(1) for row in grid)
        minutes = 0
        while frontier and fresh:
            following: list[tuple[int, int]] = []
            for r, c in frontier:
                for y, x in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):
                    if 0 <= y < rows and 0 <= x < cols and grid[y][x] == 1:
                        grid[y][x] = 2
                        fresh -= 1
                        following.append((y, x))
            frontier = following
            minutes += 1
        return minutes if fresh == 0 else -1
