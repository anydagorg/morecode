"""A still drawing: three orders in which to keep meetings, and what each leaves."""

from itertools import combinations

from visuals import column, still, table

HOURS = range(1, 9)
meetings = [(1, 9), (2, 5), (4, 6), (5, 8)]


def clash(a, b):
    return a[0] < b[1] and b[0] < a[1]


def keep(order):
    kept = []
    for meeting in sorted(meetings, key=order):
        if not any(clash(meeting, other) for other in kept):
            kept.append(meeting)
    return kept


def drawing(kept):
    cells = {m: [(i, at) for at, h in enumerate(HOURS) if m[0] <= h < m[1]] for i, m in enumerate(meetings)}
    return table(
        [["•" if start <= h < end else None for h in HOURS] for start, end in meetings],
        [f"{start}-{end}" for start, end in meetings],
        HOURS,
        done=[cell for m in kept for cell in cells[m]],
    )


by_start, by_length, by_end = keep(lambda m: m[0]), keep(lambda m: m[1] - m[0]), keep(lambda m: m[1])
most = max(
    size
    for size in range(len(meetings) + 1)
    for pick in combinations(meetings, size)
    if not any(clash(a, b) for a, b in combinations(pick, 2))
)
assert (len(by_start), len(by_length), len(by_end), most) == (1, 1, 2, 2)
still(
    "Keep as many meetings as you can. In green, what each order keeps. The one that starts first may last all day, and the "
    "shortest may stand in the way of two. The one that ends first leaves the most time.",
    column(drawing(by_start), title="Earliest start first: 1"),
    column(drawing(by_length), title="Shortest first: 1"),
    column(drawing(by_end), title="Earliest end first: 2"),
)
