"""The day is an input of the job, so Tuesday 3 November can be run again in December."""

from datetime import date

from visuals import at, go, scene, step

DAY, LATER = date(2026, 11, 3), date(2026, 12, 15)
assert DAY.strftime("%A") == LATER.strftime("%A") == "Tuesday"
BEFORE_LATER = date(2026, 12, 14)
assert (LATER - BEFORE_LATER).days == 1

s = scene(wide=(680, 250), narrow=(340, 250))
s.part("head_in", "none", (100, 16), (56, 16), name="orders of")
s.part("head_out", "none", (580, 16), (284, 16), name="revenue of")
s.part("job", "block", at(340, 132, size=(170, 56)), at(170, 132, size=(100, 56)), name="the job")
for n, (day, name) in enumerate(((DAY, "3 Nov"), (BEFORE_LATER, "14 Dec"))):
    y = 76 + 112 * n
    s.part(f"in{n}", "block", at(100, y, size=(150, 52)), at(56, y, size=(96, 52)), name=name)
    s.part(f"out{n}", "block", at(580, y, size=(150, 52)), at(284, y, size=(96, 52)), name=name)
    s.wire(f"read{n}", f"in{n}", "job", points=[(183, y), (230, y), (230, 132), (247, 132)], narrow={"points": [(106, y), (113, y), (113, 132), (118, 132)]})
    s.wire(f"write{n}", "job", f"out{n}", points=[(433, 132), (450, 132), (450, y), (497, y)], narrow={"points": [(222, 132), (227, 132), (227, y), (234, y)]})


def show(say, asked, figures, on=None, later="kept", **drawn):
    values = {"job": asked, "in0": "kept", "in1": later, "out0": figures[0], "out1": figures[1]}
    hidden = [f"{way}{n}" for way in ("read", "write") for n in (0, 1) if n != on]
    filled = {f"{part}{on}": 1 for part in ("in", "out")} if on is not None else {}
    step(say, s.draw(values=values, hidden=hidden, filled={"job": 1} | filled, **drawn))


show("The job is **told which day** to work on. Early on Wednesday 4 November it runs for 3 November.", "for 3 Nov", ["written", "none yet"], on=0, later="none yet", moves=[go("read0", "write0", tag="3 Nov")])
show("On Tuesday 15 December a bug is found in what it wrote for 3 November.", "idle", ["wrong", "written"])
show("The bug is fixed and the job runs for 3 November again: it reads that day and **replaces** it.", "for 3 Nov", ["fixed", "written"], on=0, moves=[go("read0", "write0", tag="3 Nov")])
show("A job that takes “yesterday” from `now()` would do **14 December**, and 3 November would stay wrong.", "uses now()", ["wrong", "done again"], on=1, moves=[go("read1", "write1", tag="14 Dec")])
