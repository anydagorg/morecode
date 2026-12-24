"""A still drawing: two intervals apart, touching, overlapping, and one inside the other."""

from visuals import column, still, table

HOURS = range(1, 8)


def pair(a, b):
    """One row for each, with the hours from its start up to its end; those they share in red."""
    cells = [{(row, at) for at, hour in enumerate(HOURS) if start <= hour < end} for row, (start, end) in enumerate((a, b))]
    shared = {at for _, at in cells[0]} & {at for _, at in cells[1]}
    assert bool(shared) == (a[0] < b[1] and b[0] < a[1])
    return table(
        [[None] * len(HOURS) for _ in range(2)],
        ["a", "b"],
        HOURS,
        open=cells[0] | cells[1],
        bad=[(row, at) for row in (0, 1) for at in shared],
    )


still(
    "Hours of a day: 1 to 4 is hours 1, 2 and 3. In red, the hours that two of them share.",
    column(pair((1, 3), (5, 7)), pair((1, 4), (4, 7)), title="No overlap", note="One may end at 4 as the other starts."),
    column(pair((1, 5), (3, 7)), pair((1, 8), (3, 5)), title="Overlap", note="Each starts before the other ends."),
)
