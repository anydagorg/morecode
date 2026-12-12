"""A still drawing: what a flood from the edge of a grid does not reach is enclosed."""

from visuals import column, still, table

grid = ["XXXXX", "XOOXX", "XXOXO", "XXXXO", "XOXXX"]
size = len(grid)
cells = [(r, c) for r in range(size) for c in range(size) if grid[r][c] == "O"]
edge = [(r, c) for r, c in cells if r in (0, size - 1) or c in (0, size - 1)]

reached, stack = set(edge), list(edge)
while stack:
    r, c = stack.pop()
    for at in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
        if at in cells and at not in reached:
            reached.add(at)
            stack.append(at)
enclosed = [at for at in cells if at not in reached]
assert len(enclosed) == 3 and len(reached) == 3


def drawn(title, **state):
    board = table([list(line) for line in grid], rows=range(size), cols=range(size), **state)
    return column(board, title=title)


still(
    "Which O are enclosed by X? Asking each one is hard. Flood from every O on the edge instead, in blue: "
    "those are open to the outside. What the flood did not reach, in green, is enclosed.",
    drawn("Flood from the edge", open=reached),
    drawn("What is left", done=enclosed),
)
