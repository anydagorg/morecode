"""A still drawing: every count is built on the first cell."""

from visuals import column, row, still

steps, total = [1, 2], 5


def table(first):
    ways = [first] + [0] * total
    for i in range(1, total + 1):
        ways[i] = sum(ways[i - step] for step in steps if step <= i)
    return ways


wrong, good = table(0), table(1)
assert not any(wrong) and good == [1, 1, 2, 3, 5, 8]

still(
    "How many ways to climb 5 stairs, one or two at a time. Every cell adds up cells before it.",
    column(
        row(wrong, "ways", "stairs", bad=0),
        title="The first cell is 0",
        note="Nothing is ever added: `0` ways.",
    ),
    column(
        row(good, "ways", "stairs", now=0, done=total),
        title="The first cell is 1",
        note=f"No step is one way: `{good[-1]}` ways.",
    ),
)
