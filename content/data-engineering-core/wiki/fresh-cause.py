"""One missing file, first as an alert from everything that needs it, then as one alert."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 11, 27).strftime("%A") == "Friday"
TABLES = ["late_parcels", "courier_costs"]
REPORTS = [["Late by country", "Late by week"], ["Cost by month", "Cost per parcel"]]
WAITING = [f"t{i}" for i in range(2)] + [f"r{i}{j}" for i in range(2) for j in range(2)]
ALERTS = 1 + len(WAITING)
assert ALERTS == 7 and len(WAITING) == 6

s = scene(wide=(680, 282), narrow=(340, 446))
s.part("file", "file", at(66, 134, badge=(0, -44)), at(64, 46, badge=(56, -10)), name="Courier's file")
s.part("load", "block", at(214, 134, size=(130, 56), badge=(0, -42)), at(244, 56, size=(140, 56), badge=(0, -38)), name="deliveries")
for i, table in enumerate(TABLES):
    y = 72 + i * 134
    s.part(f"t{i}", "block", at(388, y, size=(150, 56), badge=(0, 13)), at(170, 162 + i * 148, size=(172, 52), badge=(0, 12)), name=table)
    s.wire(f"to{i}", "load", f"t{i}", points=[(287, 126 + i * 16), (293, 126 + i * 16), (293, y), (305, y)], narrow={"points": [(210, 92), (210, 110), (170, 110), (170, 128)]} if i == 0 else {"points": [(290, 92), (290, 110), (328, 110), (328, 310), (264, 310)]})
    for j, report in enumerate(REPORTS[i]):
        yy = 38 + i * 134 + j * 68
        s.part(f"r{i}{j}", "block", at(590, yy, size=(164, 52), badge=(0, 12)), at(84 + j * 154, 230 + i * 148, size=(146, 52), badge=(0, 12)), name=report)
        s.wire(f"to{i}{j}", f"t{i}", f"r{i}{j}", points=[(471, y - 8 + j * 16), (486, y - 8 + j * 16), (486, yy), (500, yy)], narrow={"points": [(130 + j * 80, 194 + i * 148), (130 + j * 80, 198 + i * 148)]})


def show(say, file, load, rest, **drawn):
    step(say, s.draw(values={"load": load} | ({id: rest for id in WAITING} if rest else {}), badges={"file": file} | drawn.pop("badges", {}), **drawn))


MISSING = ("missing", "bad")
show("Friday 27 November, 02:00. The **courier's file** of Thursday's deliveries is not there.", MISSING, "waits for it", "waits", now="file")
show("The load of `deliveries` fails. Two tables are built from it, and four reports read those.", MISSING, "failed", "not updated", bad=["file", "load"])
show(f"When each of them sends an alert of its own, there are **{ALERTS}**. Which one do you read first?", MISSING, "failed", None, bad=["file", "load"], badges={id: ("alert", "bad") for id in ["load", *WAITING]})
show("Group them by cause: **one** alert, for the file. It lists the six that wait for it.", MISSING, "failed", "in the alert", bad=["file", "load"], badges={"load": ("1 alert", "bad")})
show("The courier sends the file, and the load runs again. The six follow, and the one alert is closed.", ("here", "done"), "loaded", "up to date", done=["load"], badges={"load": ("closed", "done")}, filled={"load": 1})
