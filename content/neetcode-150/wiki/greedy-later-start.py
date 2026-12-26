"""A still drawing: a later start has less in the tank than one that came past it, so it fails too."""

from itertools import accumulate

from visuals import column, row, still

gains = [2, 5, -8]


def tank(start):
    """What is in the tank after each place, nothing before the start."""
    return [""] * start + list(accumulate(gains[start:]))


def drawn(start):
    return row(tank(start), top="tank", below="gain", names=gains, bad=len(gains) - 1)


early, late = tank(0), tank(1)
assert early == [2, 7, -1] and late == ["", 5, -3]
assert all(a - b == gains[0] > 0 for a, b in zip(early[1:], late[1:]))

still(
    "The tank after each place. Whoever starts later misses the fuel from before, and runs dry too.",
    column(drawn(0), title="Start at place 0", note=f"{early[0]} left at place 1, and still dry."),
    column(drawn(1), title="Start at place 1", note=f"Always {gains[0]} less, so dry as well."),
)
