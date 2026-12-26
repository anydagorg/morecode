"""A still drawing: what the two numbers are, for each kind of problem."""

from visuals import array, column, still, table


def blank(rows, cols, now):
    """A table that says only what its sides are, and where you are in it."""
    return table([[None] * len(cols) for _ in rows], rows, cols, now=now)


row = [""] * 5

still(
    "Find the picture that looks like your problem. Two numbers say where you are in it.",
    column(
        blank("lan", "plan", [(0, 0), (0, 1), (1, 2), (2, 3)]),
        title="Grid paths, two strings",
        note="How far along each side.",
    ),
    column(
        blank([2, 3, 4], range(1, 5), (2, 3)),
        title="Knapsack",
        note="An item, and an amount.",
    ),
    column(
        array(row, (0, 4)),
        array(row, (0, 2)),
        array(row, (1, 2)),
        title="Ranges",
        note="Where a piece starts and ends.",
    ),
)
