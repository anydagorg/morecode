"""The first copy gives each old order one row, and the log gives everything after position 900."""

from visuals import records, step

START = 900
ROWS = [[900, "9001", "read", "delivered"], [900, "9002", "read", "placed"], [902, "9002", "update", "shipped"], [903, "9003", "insert", "placed"]]
assert all(position >= START for position, *_ in ROWS)
assert round(40_000_000 / 10_000 / 60) == 67 and 22 * 60 + 67 == 23 * 60 + 7
COLS = ["position", "order", "change", "status"]


def table(n, **marks):
    return records(COLS, ROWS[:n] + [["…", "…", "…", "…"]] * (len(ROWS) - n), **marks)


step("Sunday, 22:00. The reader notes **position 900**, then copies the 40 million orders.", table(0))
step("Order 9001 comes as it is **now**: delivered. How it got there, the copy doesn't say.", table(1, now=0))
step("Order 9002 comes too: placed. Soon after, **it ships**, while the copy still runs. That is change 902.", table(2, now=1))
step("23:07. The copy is done. The reader goes on **from 900**: 902 arrives, then order 9003.", table(4, now=[2, 3]))
step("From here on **every change** is kept. For order 9001, the history begins with what the copy saw.", table(4, done=[1, 2, 3], open=0))
