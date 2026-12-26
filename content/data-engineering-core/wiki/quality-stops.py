"""A day that was loaded twice is caught in staging, and never reaches the report."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 11, 11).strftime("%A") == "Wednesday"
ORDERS = 44_000  # a Tuesday
TWICE = 2 * ORDERS
assert TWICE == 88_000

s = scene(wide=(680, 262), narrow=(340, 396))
s.part("run", "server", at(60, 62), at(60, 52), name="The run")
s.part("aside", "block", at(244, 62, size=(160, 60)), at(250, 52, size=(150, 60)), name="staging")
s.part("check", "shield", at(424, 62, badge=(0, -48)), at(250, 164, badge=(0, -46)), name="Check")
s.part("table", "block", at(594, 62, size=(150, 60)), at(80, 164, size=(140, 60)), name="orders")
s.part("report", "browser", at(594, 192, value=(0, 62)), at(80, 304, value=(0, 62)), name="Report")
s.part("clock", "clock", at(60, 192, value=(0, 40)), at(250, 304, value=(0, 40)))
s.wire("load", "run", "aside", points=[(96, 62), (157, 62)], narrow={"points": [(96, 52), (168, 52)]})
s.wire("test", "aside", "check", points=[(331, 62), (388, 62)], narrow={"points": [(250, 89), (250, 106)]})
s.wire("publish", "check", "table", points=[(460, 62), (512, 62)], narrow={"points": [(212, 164), (157, 164)]})
s.wire("read", "table", "report", points=[(594, 99), (594, 150)], narrow={"points": [(80, 201), (80, 262)]})
WIRES = ["load", "test", "publish", "read"]


def show(say, time, on, aside, table, **drawn):
    step(say, s.draw(hidden=[w for w in WIRES if w not in on], values={"clock": time, "aside": aside, "table": table, "report": table}, **drawn))


OLD, NEW = "up to Monday", "up to Tuesday"
fails = {"check": ("fails", "bad")}
show(f"Wednesday 11 November. The load of Tuesday's {ORDERS:,} orders was tried twice, and both tries went in.", "02:20", ["load"], f"{TWICE:,} rows", OLD, now="load", moves=[go("load", tag="Tuesday, twice")], filled={"aside": 1})
show(f"The **check** counts {TWICE:,} rows, but only {ORDERS:,} different order ids. No id may be there twice.", "02:25", ["test"], f"{TWICE:,} rows", OLD, now=["test", "check"], badges=fails, filled={"aside": 1})
show("The run **stops here**. Nothing is published, and the team gets an alert.", "02:25", ["publish"], f"{TWICE:,} rows", OLD, bad=["publish", "check"], badges=fails, filled={"aside": 1})
show("The report still ends on **Monday**, and says so. It is a day old, but no figure in it is wrong.", "07:00", ["read"], f"{TWICE:,} rows", OLD, now="read", bad="check", badges=fails, filled={"aside": 1, "table": 1})
show("Somebody loads the day again, once. Now the check **passes**, and Tuesday is published.", "07:40", ["load", "test", "publish", "read"], f"{ORDERS:,} rows", NEW, now=["publish", "read"], badges={"check": ("passes", "done")}, filled={"table": 1}, moves=[go("load", "test", "publish", tag="Tuesday", ms=2400)])
