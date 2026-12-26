"""An incremental run rebuilds only the days whose revenue may have changed."""

from visuals import records, step

ORDER = 25  # euros of goods in an order, on average
NEW, CANCELLED = 40_000, 200
BEFORE = {"Fri 30 Oct": 1_020_000, "Sat 31 Oct": 900_000, "Sun 1 Nov": 800_000, "Mon 2 Nov": None}
CHANGES = {"Sat 31 Oct": "cancelled", "Mon 2 Nov": "new"}
after = BEFORE | {"Sat 31 Oct": BEFORE["Sat 31 Oct"] - CANCELLED * ORDER, "Mon 2 Nov": NEW * ORDER}
assert after["Sat 31 Oct"] == 895_000 and after["Mon 2 Nov"] == 1_000_000
DAYS = list(BEFORE)
REDONE = [DAYS.index(day) for day in CHANGES]
# What happened to the orders of each day since the last run: shipping leaves the revenue as it is.
SINCE = {day: CHANGES.get(day, "shipped") for day in DAYS}


def show(say, revenue, changes, redoing=(), **drawn):
    said = {day: f"€{figure:,}" if figure else "not built" for day, figure in revenue.items()}
    said |= {day: "adding up" for day in redoing}
    rows = [[day, changes.get(day, "none"), said[day]] for day in DAYS]
    step(say, records(["day", "changes", "revenue"], rows, **drawn))


show("`daily_revenue` as Sunday night's run left it. Monday is not in it yet.", BEFORE, {})
show("By Monday night, Monday's 40,000 orders are in and 200 of **Saturday** are cancelled. Shipping changes no revenue.", BEFORE, SINCE, now=REDONE)
show("An **incremental** run reads the orders of those two days only, all of them, and adds each day up.", BEFORE, SINCE, redoing=CHANGES, now=REDONE)
show("At an assumed €25 an order, Saturday becomes €895,000 and Monday €1,000,000. Friday and Sunday are **not touched**.", after, SINCE, done=REDONE)
