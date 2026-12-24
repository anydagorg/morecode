"""A still drawing: the two techniques on the same meetings, told apart by their last row."""

from visuals import column, still, table

HOURS = range(1, 9)
meetings = [(1, 4), (2, 6), (3, 5), (7, 9)]
names = [f"{start}-{end}" for start, end in meetings]
rows = [["•" if start <= h < end else None for h in HOURS] for start, end in meetings]
last = len(meetings)

count = [sum(start <= h < end for start, end in meetings) for h in HOURS]
covered = [at for at, running in enumerate(count) if running]
most = [at for at, running in enumerate(count) if running == max(count)]
assert [HOURS[at] for at in covered] == [1, 2, 3, 4, 5, 7, 8], "two blocks, 1-6 and 7-9"
assert max(count) == 3 and len(most) == 1

still(
    "The same four meetings, and two questions. Look at the last row.",
    column(
        table([*rows, ["•" if running else None for running in count]], [*names, "all"], HOURS, done=[(last, at) for at in covered]),
        title="Merge and insert",
        note="Which hours are taken? Two blocks.",
    ),
    column(
        table([*rows, count], [*names, "sum"], HOURS, done=[(last, at) for at in most]),
        title="Count overlaps",
        note="How many run at once? At most 3.",
    ),
)
