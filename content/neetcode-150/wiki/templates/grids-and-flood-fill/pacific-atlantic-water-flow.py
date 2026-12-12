class Solution:
    def pacificAtlantic(self, heights: list[list[int]]) -> list[list[int]]:
        rows, cols = len(heights), len(heights[0])

        def higher(cell):
            here = heights[cell[0]][cell[1]]
            return [(r, c) for r, c in sides(heights, *cell) if heights[r][c] >= here]

        cells = [(r, c) for r in range(rows) for c in range(cols)]
        pacific = flood([(r, c) for r, c in cells if r == 0 or c == 0], higher)
        atlantic = flood([(r, c) for r, c in cells if r == rows - 1 or c == cols - 1], higher)
        return [list(cell) for cell in pacific & atlantic]
