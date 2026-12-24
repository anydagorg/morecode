"""A still drawing: the three techniques by what they answer, one to a column."""

from visuals import array, column, still


def row(n, **marks):
    """`n` items in order of size, the largest last."""
    return array([""] * n, **marks)


k = 2

still(
    "Find the picture that looks like your question. Each row is a moment later, with the largest last.",
    column(
        *(row(n, done=range(n - k, n)) for n in (3, 4, 5)),
        title="Top k",
        note="The largest few of all so far.",
    ),
    column(
        *(row(n, done=n // 2) for n in (1, 3, 5)),
        title="Two heaps",
        note="The middle of all so far.",
    ),
    column(
        row(5, done=4),
        row(5, done=4, open=1),
        row(5, done=4, open=2),
        title="Scheduling",
        note="The largest, again and again. What is left of it goes back.",
    ),
)
