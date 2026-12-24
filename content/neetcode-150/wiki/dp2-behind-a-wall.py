"""A still drawing: a first row full of 1, and one that stops at the wall."""

from visuals import column, still, table

grid = ["..#.", "....", ".#.."]
behind, corner = (0, 3), (2, 3)


def fill(look):
    """The paths to each cell. Without `look`, the first row and column are 1 but for the walls."""
    paths = [[0] * len(grid[0]) for _ in grid]
    for r, line in enumerate(grid):
        for c, cell in enumerate(line):
            if cell == "#":
                continue
            if (r, c) == (0, 0) or (not look and 0 in (r, c)):
                paths[r][c] = 1
            else:
                paths[r][c] = (paths[r - 1][c] if r else 0) + (paths[r][c - 1] if c else 0)
    return paths


def draw(paths, **state):
    cells = [["#" if grid[r][c] == "#" else x for c, x in enumerate(line)] for r, line in enumerate(paths)]
    return table(cells, range(len(grid)), range(len(grid[0])), **state)


wrong, good = fill(False), fill(True)
assert (wrong[0][3], wrong[2][3]) == (1, 5)
assert (good[0][3], good[2][3]) == (0, 4)

still(
    "No path gets past the wall in the first row.",
    column(
        draw(wrong, bad=[behind, corner]),
        title="The first row is all 1",
        note="One path too many: 5.",
    ),
    column(
        draw(good, done=[behind, corner]),
        title="Behind the wall it is 0",
        note="The answer is 4.",
    ),
)
