"""The shop renames `total`. The pipeline copies whatever columns there are, so nothing fails and
Wednesday's revenue is empty."""

from datetime import datetime

from visuals import at, go, scene, step

SHIPS, READ = datetime(2026, 12, 9, 15), datetime(2026, 12, 10, 7)
assert SHIPS.strftime("%A") == "Wednesday" and READ.strftime("%A") == "Thursday"
HOURS = int((READ - SHIPS).total_seconds() // 3600)
assert HOURS == 16
OLD, NEW, MODEL_READS = "total", "goods_total", "total"

s = scene(wide=(680, 320), narrow=(340, 430))
s.part("app", "server", at(66, 56, value=(0, 74)), at(64, 44, value=(0, 74)), name="App writes")
s.part("orders", "database", at(330, 56, value=(0, 76)), at(262, 44, value=(0, 76)), name="orders")
s.part("copy", "block", at(592, 56, size=(140, 62)), at(262, 196, size=(130, 62)), name="copy")
s.part("raw", "table", at(592, 206, value=(0, 74)), at(262, 340, value=(0, 74)), name="raw_orders")
s.part("model", "block", at(300, 206, size=(170, 66)), at(64, 340, size=(116, 66)), name="daily_revenue")
s.part("report", "browser", at(72, 206, value=(0, 74)), at(64, 196, value=(0, 74)), name="Report")
s.wire("write", "app", "orders", points=[(104, 56), (292, 56)], narrow={"points": [(102, 44), (222, 44)]})
s.wire("read", "orders", "copy", points=[(368, 56), (520, 56)], narrow={"points": [(262, 140), (262, 163)]})
s.wire("load", "copy", "raw", points=[(592, 89), (592, 172)], narrow={"points": [(262, 229), (262, 312)]})
s.wire("build", "raw", "model", points=[(558, 206), (387, 206)], narrow={"points": [(226, 340), (124, 340)]})
s.wire("show", "model", "report", points=[(213, 206), (112, 206)], narrow={"points": [(64, 305), (64, 290)]})


def show(say, writes, columns, filled, report, built=False, **drawn):
    """`writes` is what the shop writes (and so what `orders` has), `columns` what the raw table has,
    `filled` the one the latest night's rows have a value in, `built` that the model has run on them:
    it reads `total`, so what it then gives the report is empty without it."""
    assert filled in columns
    empty = filled != MODEL_READS
    assert (report == "Wed: empty") == (built and empty)
    values = {
        "app": writes,
        "orders": writes,
        "copy": "all columns",
        "raw": "total: empty" if empty else "total: €25",
        "model": f"reads {MODEL_READS}",
        "report": report,
    }
    step(say, s.draw(values=values, **drawn))


show("Each night the pipeline copies `orders`, and `daily_revenue` adds up the column `total`.", OLD, [OLD], OLD, "to Tuesday", now=["read", "load", "build"], moves=[go("read", "load", "build", tag="total")])
show("**Wednesday 9 December, 15:00**: the shop renames `total` to `goods_total`. Its app works fine.", NEW, [OLD], OLD, "to Tuesday", now=["app", "write", "orders"], moves=[go("write", tag="goods_total")])
show("02:00: the copy takes **all columns**. `goods_total` is new and added; `total` is left empty.", NEW, [OLD, NEW], NEW, "to Tuesday", now=["copy", "read", "load"], moves=[go("read", "load", tag="goods_total")])
show("`daily_revenue` still reads `total`. A sum of empty values is empty, and **no task fails**.", NEW, [OLD, NEW], NEW, "Wed: empty", built=True, bad=["build", "model"], moves=[go("build", "show", tag="empty")])
show(f"**07:00**: Wednesday's revenue is blank. The change was made {HOURS} hours ago, by another team.", NEW, [OLD, NEW], NEW, "Wed: empty", built=True, bad=["report", "model"])
