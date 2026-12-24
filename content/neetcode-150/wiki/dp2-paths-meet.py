"""A still drawing: two paths meet in a cell, and go on in the same ways."""

from visuals import column, still, table

grid = ["..#.", "....", ".#.."]
start, meet, end = (0, 0), (1, 1), (2, 3)


def moves(cell):
    r, c = cell
    steps = [(r, c + 1), (r + 1, c)]
    return [(i, j) for i, j in steps if i < len(grid) and j < len(grid[0]) and grid[i][j] != "#"]


def paths(a, b):
    """Every path from `a` to `b`, one by one."""
    return [[a]] if a == b else [[a, *rest] for step in moves(a) for rest in paths(step, b)]


def draw(found, mark, number=None):
    """The moves of these paths, each drawn once."""
    cells = [["#" if x == "#" else None for x in line] for line in grid]
    cells[meet[0]][meet[1]] = number
    arrows = dict.fromkeys(move for path in found for move in zip(path, path[1:]))
    return table(
        cells,
        range(len(grid)),
        range(len(grid[0])),
        arrows=[(a, b, None, mark) for a, b in arrows],
        now=meet,
    )


before, after = paths(start, meet), paths(meet, end)
assert (len(before), len(after)) == (2, 2)
assert len(paths(start, end)) == 4 == len(before) * len(after)
assert all(meet in path for path in paths(start, end))

still(
    "Two paths meet in the marked cell. From there both have the same ways on, so one number stands "
    "for both.",
    column(draw(before, "now"), title="How they came", note="Two ways to get here."),
    column(draw(after, "now", len(before)), title="How they go on", note="Only the `2` is needed."),
)
