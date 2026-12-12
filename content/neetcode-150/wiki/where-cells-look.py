"""A still drawing: which cells each kind of table reads to fill one in."""

from visuals import column, still, table


def blank(rows, cols, now, reads):
    """A table without values: the cell to fill in, and those it looks at."""
    return table(
        [[None] * cols for _ in range(rows)],
        [""] * rows,
        [""] * cols,
        now=now,
        done=reads,
        arrows=[(cell, now) for cell in reads],
    )


still(
    "In blue, a cell to fill in. In green, the cells it reads: they must be ready before it. So the kind "
    "of table says in which order to fill it.",
    column(blank(4, 5, (2, 3), [(1, 3), (2, 2), (1, 2)]), title="Grid paths, two strings: next to it"),
    column(blank(4, 5, (2, 3), [(1, 3), (1, 1)]), title="Knapsack: above, and back by a size"),
    column(blank(4, 5, (2, 3), [(2, 2), (2, 1), (1, 3), (0, 3)]), title="Ranges: every shorter one"),
)
