class Solution:
    def orangesRotting(self, grid: list[list[int]]) -> int:
        oranges = {(r, c): x for r, row in enumerate(grid) for c, x in enumerate(row) if x}

        def beside(cell):
            r, c = cell
            return [at for at in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)) if at in oranges]

        minutes = distances([cell for cell, x in oranges.items() if x == 2], beside)
        if len(minutes) < len(oranges):
            return -1
        return max(minutes.values(), default=0)
