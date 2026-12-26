"""A still drawing: an interval inside the block cuts it short when its end is taken as it is."""

from visuals import column, still, table

DAYS = range(1, 7)
block, new = (1, 5), (2, 3)
assert block[0] <= new[0] and new[1] < block[1], "it lies inside"


def days(start, end):
    return range(start - 1, end)


def drawing(end, **marks):
    """The two intervals, and the block once the second one has joined it."""
    rows = [block, new, (block[0], end)]
    cells = [["•" if start <= day <= last else None for day in DAYS] for start, last in rows]
    return table(cells, ["1-5", "2-3", "all"], DAYS, now=[(1, at) for at in days(*new)], **marks)


careless, right = new[1], max(block[1], new[1])
lost = range(careless, block[1])
assert [DAYS[at] for at in lost] == [4, 5] and right == 5

still(
    "`2-3` lies inside the block `1-5`.",
    column(
        drawing(careless, bad=[(2, at) for at in lost]),
        title="Without max: it ends on day 3",
        note="Days 4 and 5 are lost.",
    ),
    column(
        drawing(right, done=[(2, at) for at in days(block[0], right)]),
        title="With max: it ends on day 5",
        note="The later end stays.",
    ),
)
