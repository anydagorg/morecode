class Solution:
    def wallsAndGates(self, rooms: list[list[int]]) -> None:
        cells = {(r, c): x for r, row in enumerate(rooms) for c, x in enumerate(row) if x != -1}

        def beside(cell):
            r, c = cell
            return [at for at in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)) if at in cells]

        gates = [cell for cell, x in cells.items() if x == 0]
        for (r, c), steps in distances(gates, beside).items():
            rooms[r][c] = steps
