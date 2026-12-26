"""The days that were too high are computed into a spare table, checked, and the names swapped."""

from visuals import records, step

VOUCHERS = 30_000  # a day, assumed
LIVE = {"4 Aug": 990_000, "5 Aug": 1_010_000, "6 Aug": 940_000, "2 Nov": 1_000_000}
WRONG = ["5 Aug", "6 Aug", "2 Nov"]
NEW = {day: figure - VOUCHERS if day in WRONG else figure for day, figure in LIVE.items()}
assert NEW["4 Aug"] == LIVE["4 Aug"] and all(NEW[day] < LIVE[day] for day in WRONG)
REDONE = [list(LIVE).index(day) for day in WRONG]


def show(say, live, spare, **drawn):
    rows = [[day, f"€{live[day]:,}", f"€{spare[day]:,}" if spare else "empty"] for day in LIVE]
    step(say, records(["day", "live", "spare"], rows, **drawn))


show("`daily_revenue` has been too high since 5 August: vouchers were not taken off. Reports read **live**.", LIVE, None, now=REDONE)
show("The backfill writes a **spare** table. 4 August was right and is copied, later days are computed again.", LIVE, NEW, now=REDONE)
show("**Check** it first: no day missing, 4 August the same, and the computed days lower, not higher.", LIVE, NEW, done=[0, *REDONE])
show("**Swap** the names. Reports read the new figures, and the old table is there for the way back.", NEW, LIVE, focus="live")
