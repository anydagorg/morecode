"""One missing file, first as an alert from everything that needs it, then as one alert."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 11, 27).strftime("%A") == "Friday"
TABLES = ["late_parcels", "courier_costs"]
REPORTS = [["Late by country", "Late by week"], ["Cost by month", "Cost per parcel"]]
WAITING = [f"t{i}" for i in range(2)] + [f"r{i}{j}" for i in range(2) for j in range(2)]
ALERTS = 1 + len(WAITING)
assert ALERTS == 7 and len(WAITING) == 6

s = scene(wide=(680, 282), narrow=(340, 440))
s.part("file", "file", at(46, 134, badge=(0, -44)), at(60, 44, badge=(68, 0)), name="Courier's file")
s.part("load", "block", at(196, 134, size=(130, 56), badge=(0, -42)), at(250, 44, size=(140, 56), badge=(0, -36)), name="deliveries")
for i, table in enumerate(TABLES):
    y = 72 + i * 134
    s.part(f"t{i}", "block", at(378, y, size=(150, 56), badge=(0, -42)), at(170, 156 + i * 148, size=(176, 52), badge=(108, 0)), name=table)
    s.wire(f"to{i}", "load", f"t{i}", points=[(269, 134), (285, 134), (285, y), (295, y)], narrow={"points": [(250, 80), (250, 104), (170, 104), (170, 122)]} if i == 0 else {"points": [(250, 80), (250, 104), (14, 104), (14, 304), (74, 304)]})
    for j, report in enumerate(REPORTS[i]):
        yy = 38 + i * 134 + j * 68
        s.part(f"r{i}{j}", "block", at(590, yy, size=(164, 52), badge=(60, -26)), at(92 + j * 164, 224 + i * 148, size=(150, 52), badge=(46, 26)), name=report)
        s.wire(f"to{i}{j}", f"t{i}", f"r{i}{j}", points=[(461, y), (480, y), (480, yy), (500, yy)], narrow={"points": [(170, 190 + i * 148), (92 + j * 164, 190 + i * 148)]})


def show(say, file, load, rest, **drawn):
    step(say, s.draw(values={"load": load} | {id: rest for id in WAITING}, badges={"file": file} | drawn.pop("badges", {}), **drawn))


MISSING = ("missing", "bad")
show("Friday 27 November, 02:00. The **courier's file** of Thursday's deliveries is not there.", MISSING, "waits for it", "waits", now="file")
show("The load of `deliveries` fails. Two tables are built from it, and four reports read those.", MISSING, "failed", "not updated", bad=["file", "load"])
show(f"When each of them sends an alert of its own, there are **{ALERTS}**. Which one do you read first?", MISSING, "failed", "not updated", bad=["file", "load"], badges={id: ("alert", "bad") for id in ["load", *WAITING]})
show("Group them by cause: **one** alert, for the file. It lists the six that wait for it.", MISSING, "failed", "in the alert", bad=["file", "load"], badges={"load": ("1 alert", "bad")})
show("The courier sends the file, and the load runs again. The six follow, and the one alert is closed.", ("here", "done"), "loaded", "up to date", done=["load"], badges={"load": ("closed", "done")}, filled={"load": 1})
