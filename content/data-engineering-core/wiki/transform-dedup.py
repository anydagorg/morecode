"""Number the rows of each order, newest first, and keep number 1. Two rows with the same time need
a second column to sort by."""

from visuals import records, step

ROWS = [("5203", "placed", "09:00", 801), ("5203", "paid", "09:05", 802), ("5204", "placed", "10:00", 803), ("5204", "paid", "10:00", 804)]


def numbered(*by):
    """The number of each row among those of its order, the largest of `by` first."""
    found = [0] * len(ROWS)
    for order in {row[0] for row in ROWS}:
        of = [i for i, row in enumerate(ROWS) if row[0] == order]
        of.sort(key=lambda i: tuple(ROWS[i][b] for b in by), reverse=True)
        for number, i in enumerate(of, 1):
            found[i] = number
    return found


both = numbered(2, 3)
assert both == [2, 1, 2, 1]
assert ROWS[2][2] == ROWS[3][2]  # a tie on the time alone
KEPT = [i for i, number in enumerate(both) if number == 1]


def show(say, numbers, **drawn):
    rows = [[*row, number] for row, number in zip(ROWS, numbers)]
    step(say, records(["order", "status", "updated", "pos", "rn"], rows, focus="rn", **drawn))


show("`raw_orders` has several rows for one order, as each load added what it got. Which one is true now?", ["?"] * 4)
show("**Number** the rows of each order, the newest `updated` first. For order 5203 that is clear: paid.", [2, 1, "?", "?"], now=[0, 1])
show("Both rows of 5204 say 10:00. Which of them gets number 1 is **not defined**: it can differ by run.", [2, 1, "1?", "1?"], now=[2, 3])
show("Sort by the position in the log as well. Now every run gives number 1 to the same row, 804.", both, now=[2, 3])
show("**Keep number 1** and leave out the rest: one row for each order.", both, bad=[i for i in range(len(ROWS)) if i not in KEPT])
