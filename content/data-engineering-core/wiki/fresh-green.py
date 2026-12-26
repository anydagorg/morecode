"""The read copy stops, the run finds nothing new, every task succeeds, and the table is a day old."""

from datetime import datetime

from visuals import at, go, scene, step

NEWEST, LOOK = datetime(2026, 11, 19, 1, 59), datetime(2026, 11, 20, 7, 0)
assert NEWEST.strftime("%A") == "Thursday" and LOOK.strftime("%A") == "Friday"
HOURS, MINUTES = divmod(int((LOOK - NEWEST).total_seconds()) // 60, 60)
assert (HOURS, MINUTES) == (29, 1)
LIMIT = 8

s = scene(wide=(680, 290), narrow=(340, 430))
s.part("shop", "database", at(52, 56), at(60, 44), name="Shop")
s.part("copy", "database", at(196, 56, value=(0, 74)), at(262, 44, value=(0, 74)), name="Read copy")
TASKS = [("extract", 336), ("load", 470), ("build", 604)]
for i, (id, wide) in enumerate(TASKS):
    s.part(id, "block", at(wide, 56, size=(118, 56), badge=(0, -40)), at(84, 190 + i * 66, size=(140, 50), badge=(102, -10)), name=id)
s.part("table", "table", at(604, 188, value=(0, 74)), at(276, 332, value=(0, 74)), name="orders")
s.part("clock", "clock", at(52, 194, value=(0, 40)), at(60, 396, value=(66, 0)))
s.part("watch", "server", at(336, 188, value=(0, 74)), at(276, 192, 0.9, value=(0, 66)), name="Monitor")
s.wire("follow", "shop", "copy", points=[(88, 56), (160, 56)], narrow={"points": [(96, 44), (226, 44)]})
s.wire("in", "copy", "extract", points=[(232, 56), (268, 56)], narrow={"points": [(262, 130), (262, 142), (50, 142), (50, 157)]})
s.wire("w1", "extract", "load", points=[(400, 56), (404, 56)], narrow={"points": [(84, 223), (84, 223)]})
s.wire("w2", "load", "build", points=[(534, 56), (538, 56)], narrow={"points": [(84, 289), (84, 289)]})
s.wire("write", "build", "table", points=[(604, 90), (604, 152)], narrow={"points": [(162, 338), (236, 338)]})
s.wire("ask", "watch", "table", points=[(372, 188), (562, 188)], narrow={"points": [(276, 272), (276, 300)]})


def show(say, time, copy, rows, ticks=0, watch="not there yet", **drawn):
    badges = {id: ("done", "done") for id, _ in TASKS[:ticks]} | drawn.pop("badges", {})
    values = {"clock": time, "copy": copy, "watch": watch, "table": "to Thu 01:59"} | dict(zip(("extract", "load", "build"), rows))
    hidden = {"w1", "w2"} | ({"ask"} if watch == "not there yet" else set())
    step(say, s.draw(values=values, badges=badges, hidden=sorted(hidden), **drawn))


DONE = ("rows read", "rows loaded", "days built")
NONE = ("0 new rows", "0 rows", "0 days")
STOPPED = {"copy": ("stopped", "bad")}
show("Thursday 19 November. The run is done. Since 02:00 the **read copy** no longer follows the shop.", "Thu 02:40", "to Thu 02:00", DONE, 3, bad="follow")
show("Friday's run asks for the orders since then. The copy has **none**, and that is no error.", "Fri 02:00", "to Thu 02:00", ("0 new rows", "waits", "waits"), 1, bad="follow", now="in", moves=[go("in", tag="0 rows")])
show("Nothing to load, nothing to build. **Every task is green**, and the run is over after 4 minutes.", "Fri 02:04", "to Thu 02:00", NONE, 3, bad="follow", now="write")
show("The table stops at Thursday 01:59, the report ends on Wednesday, and **nobody was told**.", "Fri 07:00", "to Thu 02:00", NONE, 3, bad=["follow", "table"])
show(f"A monitor that looks at the **table** finds it: the newest order is {HOURS} hours old, and {LIMIT} is the limit.", "Fri 07:00", "to Thu 02:00", NONE, 3, watch=f"{HOURS} h, over {LIMIT}", bad=["follow", "table"], now=["watch", "ask"])
