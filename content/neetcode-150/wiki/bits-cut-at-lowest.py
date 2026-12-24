"""A still drawing: `x` and `x - 1`, cut in two at the lowest 1 of `x`."""

from visuals import column, still, table

WIDTH, x = 6, 44
low = (x & -x).bit_length() - 1


def part(places, **state):
    """The bits of x, x - 1 and both joined, in these places only."""
    return table(
        [[n >> i & 1 for i in places] for n in (x, x - 1, x & (x - 1))],
        ["x", "x-1", "&"],
        [2**i for i in places],
        **state,
    )


before, after = list(range(WIDTH - 1, low, -1)), list(range(low, -1, -1))
assert all(x >> i & 1 == (x - 1) >> i & 1 for i in before), "the same"
assert all(x >> i & 1 != (x - 1) >> i & 1 for i in after), "the opposite"

still(
    f"The six bits of {x} and of {x - 1}, cut in two at the lowest 1 of {x}.",
    column(
        part(before, done=[(2, i) for i in range(len(before))]),
        title="Before the lowest 1",
        note="Both rows are the same: `&` keeps it.",
    ),
    column(
        part(after, now=[(0, 0)]),
        title="From the lowest 1 on",
        note="Every bit is the opposite: `&` clears it.",
    ),
)
