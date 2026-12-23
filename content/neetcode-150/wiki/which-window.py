"""A still drawing: the three techniques on the same row, one to a column."""

from visuals import array, column, still

r = [""] * 6

still(
    "Find the picture that looks like your question.",
    column(
        array(r, (0, 2)),
        array(r, (1, 3)),
        array(r, (2, 4)),
        title="Fixed window",
        note="The width is given: every block of 3.",
    ),
    column(
        array(r, (0, 1)),
        array(r, (0, 2)),
        array(r, (3, 5)),
        title="Variable window",
        note="The longest or shortest stretch that follows a rule.",
    ),
    column(
        array(r, (0, 2), done=[2]),
        array(r, (1, 3), done=[2]),
        array(r, (3, 5), done=[4]),
        title="Window with a deque",
        note="The largest or smallest value in every window.",
    ),
)
