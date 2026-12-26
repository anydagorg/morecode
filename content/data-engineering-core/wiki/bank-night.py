"""Tuesday becomes a finished day: read in one go, added up, compared, and only then shown."""

from visuals import at, go, scene, step

s = scene(wide=(680, 290), narrow=(340, 430))
s.part("core", "database", at(60, 66), at(56, 54), name="Core system")
s.part("entries", "block", at(262, 66, size=(170, 64), badge=(0, 46)), at(238, 54, size=(170, 62), badge=(0, 44)), name="entries")
s.part("draft", "block", at(562, 66, size=(200, 64), badge=(0, 46)), at(238, 176, size=(170, 62), badge=(0, 44)), name="new evening")
s.part("check", "shield", at(562, 212, badge=(74, 0)), at(238, 300, badge=(66, 0)), name="Check")
s.part("table", "block", at(316, 212, size=(210, 64), badge=(0, 46)), at(92, 398, size=(168, 60), badge=(0, -42)), name="daily_balances")
s.part("clock", "clock", at(60, 212, value=(0, 40)), at(56, 190, value=(0, 40)))
s.wire("load", "core", "entries")
s.wire("sum", "entries", "draft", narrow={"points": [(300, 87), (300, 143)]})
s.wire("test", "draft", "check", points=[(562, 101), (562, 172)], narrow={"points": [(170, 209), (170, 300), (204, 300)]})
s.wire("show", "check", "table", points=[(526, 212), (423, 212)], narrow={"points": [(238, 354), (238, 398), (178, 398)]})
OLD = {"entries": "up to Monday", "draft": "empty", "table": "up to Monday"}


def show(say, time, values=None, **drawn):
    step(say, s.draw(values=OLD | {"clock": time} | (values or {}), **drawn))


show("After midnight the core system **closes Tuesday**. From now on no entry is booked on that day.", "00:30", now="core")
v = {"entries": "up to Tuesday"}
show("The load reads Tuesday's **1.5 million entries**, and in the same moment every account's balance.", "00:40", v, now="load", moves=[go("load", tag="Tuesday")], badges={"entries": ("1.5M added", "done")})
v |= {"draft": "800,000 rows"}
show("Monday's balance plus Tuesday's entries is **Tuesday evening**, with a row for every account.", "02:00", v, now="sum", moves=[go("sum", tag="Mon + entries")])
show("The new evening is **compared** with the core system's balances, before anyone can see it.", "02:20", v, now="test", moves=[go("test", tag="800,000")], badges={"check": ("equal", "done")})
v |= {"table": "up to Tuesday"}
show("Only then it goes into `daily_balances`. If they differ, readers **keep Monday**, with its date on it.", "02:30", v, now="show", moves=[go("show", tag="Tuesday")], badges={"table": ("published", "done")})
