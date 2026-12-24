"""A still drawing: the same starts and ends in other pairs give the same count at every hour."""

from visuals import column, still, table

HOURS = range(1, 8)
meetings = [(1, 4), (2, 6), (4, 7), (5, 8)]
others = [(1, 8), (2, 4), (4, 7), (5, 6)]


def count(pairs):
    return [sum(start <= h < end for start, end in pairs) for h in HOURS]


for side in (0, 1):
    assert sorted(m[side] for m in meetings) == sorted(m[side] for m in others)
assert set(meetings) != set(others) and count(meetings) == count(others) and max(count(meetings)) == 3


def drawing(pairs):
    running = count(pairs)
    cells = [["•" if start <= h < end else None for h in HOURS] for start, end in pairs]
    most = [(len(pairs), at) for at, n in enumerate(running) if n == max(running)]
    return table([*cells, running], [*(f"{start}-{end}" for start, end in pairs), "sum"], HOURS, done=most)


still(
    "The same starts and the same ends, in other pairs. The last row does not change.",
    column(drawing(meetings), title="The meetings", note="Starts 1, 2, 4, 5. Ends 4, 6, 7, 8."),
    column(drawing(others), title="Other pairs", note="Starts 1, 2, 4, 5. Ends 4, 6, 7, 8."),
)
