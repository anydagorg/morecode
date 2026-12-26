"""A still drawing: at the same hour, a start that is counted before an end needs a room too many."""

from itertools import accumulate

from visuals import column, still, table

first, second = (1, 4), (4, 7)
assert first[1] == second[0], "one ends as the other starts"
changes = [(first[0], 1), (first[1], -1), (second[0], 1), (second[1], -1)]
starts_first = sorted(changes, key=lambda c: (c[0], -c[1]))
ends_first = sorted(changes)


def drawing(order, **mark):
    """What happens, in the order it is counted; the marked cell is the count when `4-7` starts."""
    rooms = list(accumulate(change for _, change in order))
    at = order.index((second[0], 1))
    (state, expected), = mark.items()
    assert rooms[at] == max(rooms) == expected
    signs = ["+1" if change == 1 else "-1" for _, change in order]
    return table([signs, rooms], ["±1", "sum"], [hour for hour, _ in order], **{state: (1, at)})


still(
    "`1-4` ends at 4, and `4-7` starts at 4. One room is enough for both.",
    column(
        drawing(starts_first, bad=2),
        title="At 4, the start first",
        note="Two rooms: the first is not free yet.",
    ),
    column(
        drawing(ends_first, done=1),
        title="At 4, the end first",
        note="One room: it is free again in time.",
    ),
)
