"""A still drawing: after a gap the block is finished, but only when the intervals are sorted."""

from visuals import column, still, table

DAYS = range(1, 10)
any_order = [(1, 3), (6, 7), (8, 9), (2, 4)]
in_order = sorted(any_order)
gap = (6, 7)


def days(intervals, *which):
    return [(i, day - 1) for i, one in enumerate(intervals) if one in which for day in range(one[0], one[1] + 1)]


def drawing(intervals, **marks):
    cells = [["•" if start <= day <= end else None for day in DAYS] for start, end in intervals]
    return table(cells, [f"{start}-{end}" for start, end in intervals], DAYS, now=days(intervals, gap), **marks)


def split(intervals):
    """The block that is open when the gap comes, and what is still to come."""
    at = intervals.index(gap)
    return intervals[:at], intervals[at + 1 :]


before, later = split(any_order)
late = [one for one in later if one[0] <= max(end for _, end in before)]
assert before == [(1, 3)] and late == [(2, 4)], "2-4 comes after the gap and still joins"
finished, rest = split(in_order)
end = max(end for _, end in finished)
assert finished == [(1, 3), (2, 4)] and end < gap[0] and all(start > gap[0] for start, _ in rest)

still(
    "From top to bottom, `6-7` comes and leaves a gap. Is the block before it finished?",
    column(
        drawing(any_order, open=days(any_order, *before), bad=days(any_order, *late)),
        title="Not sorted: no",
        note="`2-4` comes last, and still joins `1-3`.",
    ),
    column(
        drawing(in_order, done=days(in_order, *finished)),
        title="Sorted by start: yes",
        note="The others start later still.",
    ),
)
