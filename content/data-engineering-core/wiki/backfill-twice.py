"""A job that adds up Monday's revenue runs twice: appending a row doubles the report, replacing the
day's row doesn't."""

from visuals import at, go, scene, step

ORDERS, AVERAGE = 40_000, 25
DAY = ORDERS * AVERAGE
assert DAY == 1_000_000

s = scene(wide=(680, 250), narrow=(340, 432))
s.part("orders", "block", at(100, 90, size=(160, 56)), at(170, 40, size=(160, 56)), name="Monday orders")
s.part("job", "server", (340, 90), (170, 130), name="the job")
s.part("row1", "block", at(580, 64, size=(160, 52)), at(170, 248, size=(200, 52)), name="row for Monday")
s.part("row2", "block", at(580, 128, size=(160, 52)), at(170, 308, size=(200, 52)), name="second row")
s.part("sum", "block", at(340, 208, size=(260, 52), badge=(184, 0)), at(170, 372, size=(230, 52), badge=(0, 44)), name="report: Monday")
s.wire("read", "orders", "job", points=[(188, 90), (306, 90)], narrow={"points": [(170, 76), (170, 90)]})
s.wire("write", "job", "row1", points=[(374, 90), (440, 90), (440, 64), (492, 64)], narrow={"points": [(170, 190), (170, 214)]})


def show(say, first, second, **drawn):
    total = sum((first, second))
    values = {
        "orders": f"{ORDERS:,}",
        "row1": f"€{first:,}" if first else "none",
        "row2": f"€{second:,}" if second else "none",
        "sum": f"€{total:,}" if total else "none",
    }
    filled = {part: 1 for part, figure in (("row1", first), ("row2", second)) if figure}
    step(say, s.draw(values=values, filled={"orders": 1} | filled, **drawn))


RUN = [go("read", "write", tag="Monday")]
show("A job adds up Monday's 40,000 orders and writes one row: **€1,000,000**. It **appends** that row.", DAY, 0, moves=RUN)
show("The job runs again, after a retry or by hand. The report now says **€2,000,000**.", DAY, DAY, moves=RUN, badges={"sum": ("doubled", "bad")})
show("Now the job **replaces** Monday: it deletes the day's rows and writes one, in one transaction.", DAY, 0, moves=RUN)
show("Run it again and again: one row, €1,000,000. The job is **idempotent**.", DAY, 0, moves=RUN, badges={"sum": ("right", "done")})
