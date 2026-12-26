"""The history of order 9004 is worked out from its changes, so the order in which they arrive doesn't matter."""

from visuals import records, step

CHANGES = {904: ("placed", "€40", "10:02"), 907: ("placed", "€25", "10:09"), 915: ("shipped", "€25", "15:10")}


def versions(have):
    """Each change holds until the next one, by position."""
    order = sorted(have)
    ends = [CHANGES[p][2] for p in order[1:]] + ["now"]
    return [[p, *CHANGES[p], end] for p, end in zip(order, ends)]


def table(have, **marks):
    rows = versions(have)
    return records(["pos", "status", "total", "from", "to"], rows + [["…"] * 5] * (3 - len(rows)), **marks)


assert versions([904, 915, 907]) == versions([904, 907, 915])
assert versions([904, 915])[0][-1] == "15:10" and versions(CHANGES)[0][-1] == "10:09"
step("Monday, 10:05. One change is here, so there is one version. It holds **until now**.", table([904], now=0))
step("Say that 915 arrives **before 907**. The first version ends when the next one starts: at 15:10.", table([904, 915], now=1))
step("For a while the history is wrong: it says that the order was worth **€40 when it shipped**.", table([904, 915], now=0))
step("907 arrives and **takes its place** between the two. The ends are worked out again from the changes.", table([904, 907, 915], now=1))
step("Now it is right, and nobody repaired a row. At noon the order was **placed, and worth €25**.", table([904, 907, 915], done=[0, 1, 2]))
