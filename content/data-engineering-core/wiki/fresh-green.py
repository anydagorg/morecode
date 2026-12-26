"""The read copy stops, the run finds nothing new, every task succeeds, and the table is a day old."""

from datetime import datetime

from visuals import at, go, scene, step

NEWEST, LOOK = datetime(2026, 11, 19, 1, 59), datetime(2026, 11, 20, 7, 0)
assert NEWEST.strftime("%A") == "Thursday" and LOOK.strftime("%A") == "Friday"
HOURS, MINUTES = divmod(int((LOOK - NEWEST).total_seconds()) // 60, 60)
assert (HOURS, MINUTES) == (29, 1)
LIMIT = 8

s = scene(wide=(680, 262), narrow=(340, 440))
s.part("shop", "database", at(52, 56), at(70, 44), name="Shop")
s.part("copy", "database", at(196, 56, value=(0, 66)), at(262, 44, value=(0, 66)), name="Read copy")
TASKS = [("extract", 336), ("load", 470), ("build", 604)]
for i, (id, wide) in enumerate(TASKS):
    s.part(id, "block", at(wide, 56, size=(118, 56), badge=(0, -40)), at(94, 172 + i * 72, size=(164, 54), badge=(110, 0)), name=id)
s.part("table", "table", at(604, 188, value=(0, 62)), at(250, 316, value=(0, 62)), name="orders")
s.part("clock", "clock", at(52, 194, value=(0, 40)), at(60, 396, value=(66, 0)))
s.part("watch", "server", at(336, 188, value=(0, 72)), at(250, 210, 0.9, value=(0, 66)), name="Monitor")
s.wire("follow", "shop", "copy", points=[(88, 56), (160, 56)], narrow={"points": [(106, 44), (226, 44)]})
s.wire("in", "copy", "extract", points=[(232, 56), (268, 56)], narrow={"points": [(226, 64), (94, 64), (94, 137)]})
s.wire("w1", "extract", "load", points=[(400, 56), (404, 56)], narrow={"points": [(94, 204), (94, 212)]})
s.wire("w2", "load", "build", points=[(534, 56), (538, 56)], narrow={"points": [(94, 276), (94, 284)]})
s.wire("write", "build", "table", points=[(604, 90), (604, 152)], narrow={"points": [(181, 316), (208, 316)]})
s.wire("ask", "watch", "table", points=[(372, 188), (562, 188)], narrow={"points": [(290, 210), (322, 210), (322, 316), (292, 316)]})


def show(say, time, copy, rows, ticks=0, watch="not there yet", **drawn):
    badges = {id: ("done", "done") for id, _ in TASKS[:ticks]} | drawn.pop("badges", {})
    values = {"clock": time, "copy": copy, "watch": watch, "table": "to Thu 01:59"} | dict(zip(("extract", "load", "build"), rows))
    hidden = {"w1", "w2"} | ({"ask"} if watch == "not there yet" else set())
    step(say, s.draw(values=values, badges=badges, hidden=sorted(hidden), **drawn))


WAIT = ("waits", "waits", "waits")
NONE = ("0 new rows", "0 rows", "0 days")
STOPPED = {"copy": ("stopped", "bad")}
show("Thursday 19 November. The run has just read the shop's **read copy**. Then the copy stops following the shop.", "Thu 02:00", "to Thu 02:00", WAIT, bad="follow", badges={})
show("Friday, the next run. It asks for the orders since the last time, and the copy has **none**. That is no error.", "Fri 02:00", "to Thu 02:00", ("0 new rows", "waits", "waits"), 1, bad="follow", now="in", moves=[go("in", tag="0 rows")])
show("Nothing to load, nothing to build. **Every task is green**, and the run is over after 4 minutes.", "Fri 02:04", "to Thu 02:00", NONE, 3, bad="follow", now="write")
show("The report still ends on Wednesday. No task failed, so **nobody was told**.", "Fri 07:00", "to Thu 02:00", NONE, 3, bad=["follow", "table"])
show(f"A monitor that looks at the **table** finds it: the newest order is {HOURS} hours old, and {LIMIT} is the limit.", "Fri 07:00", "to Thu 02:00", NONE, 3, watch=f"{HOURS} h, over {LIMIT}", bad=["follow", "table"], now=["watch", "ask"])
