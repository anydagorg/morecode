"""A still drawing: the mirror across the diagonal, when every cell starts a swap."""

from visuals import column, still, table

grid = ["abc", "def", "ghi"]
n = len(grid)


def mirrored(first):
    """The grid after the first mirror; row `r` starts its swaps at column `first(r)`."""
    cells = [list(line) for line in grid]
    for r in range(n):
        for c in range(first(r), n):
            cells[r][c], cells[c][r] = cells[c][r], cells[r][c]
    return cells


wrong, right = mirrored(lambda r: 0), mirrored(lambda r: r + 1)
assert wrong == [list(line) for line in grid], "nothing has changed"
assert right == [list(line) for line in zip(*grid, strict=True)]

still(
    "After the first mirror, `a b c` should be the first column.",
    column(
        table(wrong, range(n), range(n), bad=[(0, c) for c in range(n)]),
        title="Every cell starts a swap",
        note="Swapped twice: nothing has changed.",
    ),
    column(
        table(right, range(n), range(n), done=[(r, 0) for r in range(n)]),
        title="Only cells above the diagonal",
        note="Swapped once: rows are columns.",
    ),
)
