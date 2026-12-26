"""Cron starts a load by the clock, on a half-written file. A DAG starts it when the extract is done."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 12, 1).strftime("%A") == "Tuesday"
USUAL, SLOW, LOAD_AT = 5, 25, 15  # minutes after 02:00: the extract, a slow one, cron's load
assert USUAL < LOAD_AT < SLOW

s = scene(wide=(680, 270), narrow=(340, 412))
s.part("clock", "clock", at(316, 36, value=(70, 0)), at(170, 30, value=(70, 0)))
s.part("extract", "block", at(84, 156, size=(130, 58)), at(64, 130, size=(112, 58)), name="extract")
s.part("file", "file", at(250, 156, value=(0, 70)), at(170, 236, value=(0, 70)), name="File")
s.part("load", "block", at(416, 156, size=(130, 58), badge=(62, -42)), at(276, 130, size=(112, 58), badge=(-52, -42)), name="load")
s.part("table", "table", at(598, 156, value=(0, 70)), at(276, 320, value=(0, 70)), name="Orders")
s.wire("at_extract", "clock", "extract", points=[(280, 36), (84, 36), (84, 123)], narrow={"points": [(136, 30), (64, 30), (64, 97)]})
s.wire("at_load", "clock", "load", points=[(398, 56), (416, 56), (416, 123)], narrow={"points": [(204, 56), (276, 56), (276, 97)]})
s.wire("write", "extract", "file", points=[(151, 156), (214, 156)], narrow={"points": [(64, 163), (64, 236), (134, 236)]})
s.wire("read", "file", "load", points=[(286, 156), (349, 156)], narrow={"points": [(206, 236), (254, 236), (254, 165)]})
s.wire("insert", "load", "table", points=[(483, 156), (562, 156)], narrow={"points": [(294, 163), (294, 290)]})
s.wire("then", "extract", "load", label="then", points=[(84, 189), (84, 252), (416, 252), (416, 189)], label_at=(150, 244), narrow={"points": [(122, 130), (218, 130)], "label_at": (154, 122)})

CRON, DAG = {"then"}, {"at_load"}


def show(say, time, hidden, extract, file, load, table, **drawn):
    values = {"clock": time, "extract": extract, "file": file, "load": load, "table": table}
    step(say, s.draw(values=values, hidden=sorted(hidden), **drawn))


show("**Cron** starts each script at its own time: the extract at 02:00, the load at 02:15.", "01:59", CRON, "at 02:00", "none yet", "at 02:15", "none yet")
show(f"Most nights the extract takes {USUAL} minutes, so the file is ready long before the load.", "02:16", CRON, f"done 02:0{USUAL}", "complete", "done", "all", done=["extract", "load"], filled={"extract": 1, "load": 1}, moves=[go("read", "insert", tag="all")])
show(f"Tuesday 1 December, after a sale: the extract needs {SLOW} minutes, and at 02:15 it is still writing.", "02:15", CRON, "writing", "half", "at 02:15", "none yet", now=["extract", "write"])
show("Cron starts the load all the same. It reads **half** a file, and may not even fail.", "02:16", CRON, "writing", "half", "done", "half", bad=["load", "table", "read"], now="extract", badges={"load": ("half", "bad")}, moves=[go("read", "insert", tag="half")])
show("A **DAG** says: load after extract. It is the order that counts, not the clock.", "02:15", DAG, "writing", "half", "waits", "none yet", now=["extract", "then"])
show(f"The extract succeeds at 02:{SLOW} and the load starts then, with the **whole** file.", f"02:{SLOW + 1}", DAG, f"done 02:{SLOW}", "complete", "done", "all", done=["extract", "load"], now="then", filled={"extract": 1, "load": 1}, moves=[go("then"), go("read", "insert", tag="all")])
