"""A still drawing: a letter written over another one loses it, and a swap keeps both."""

from visuals import column, still, table

grid = [list("abc"), list("def"), list("ghi")]
n = len(grid)
here, there = (0, 2), (2, 0)  # `c`, and where the first mirror takes it


def letters(cells):
    return sorted(x for line in cells for x in line)


written = [line[:] for line in grid]
written[there[0]][there[1]] = grid[here[0]][here[1]]
assert "g" not in letters(written)

swapped = [line[:] for line in written]
swapped[here[0]][here[1]] = grid[there[0]][there[1]]
assert letters(swapped) == letters(grid)

still(
    "`c` has to go where `g` is.",
    column(
        table(written, range(n), range(n), bad=there),
        title="Written over it",
        note="`g` is gone, unless you made a copy.",
    ),
    column(
        table(swapped, range(n), range(n), now=[here, there]),
        title="Swapped with it",
        note="Both are still in the matrix.",
    ),
)
