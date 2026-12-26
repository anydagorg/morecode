"""One check with two limits: a few orders without a country warn, thousands stop the load."""

from visuals import at, go, scene, step

NIGHTS = {"Wednesday": (44_000, 3), "Thursday": (43_000, 9_000)}
WARN, STOP = 0, 400  # more than this many orders without a country
assert all(STOP < orders * 0.01 for orders, _ in NIGHTS.values())  # the limit is a little under 1%
assert WARN < NIGHTS["Wednesday"][1] <= STOP < NIGHTS["Thursday"][1]

s = scene(wide=(680, 250), narrow=(340, 392))
s.part("day", "block", at(96, 122, size=(160, 60)), at(170, 40, size=(200, 60)), name="no country")
s.part("check", "shield", at(296, 122, badge=(0, -48)), at(170, 138, badge=(70, 0)), name="Check")
s.part("warn", "block", at(560, 44, size=(210, 60)), at(84, 262, size=(152, 60)), name="more than 0")
s.part("stop", "block", at(560, 200, size=(210, 60)), at(256, 262, size=(152, 60)), name="more than 400")
s.part("report", "block", at(296, 218, size=(160, 50)), at(170, 352, size=(200, 56)), name="report")
s.wire("in", "day", "check", points=[(183, 122), (258, 122)], narrow={"points": [(170, 77), (170, 98)]})
s.wire("towarn", "check", "warn", points=[(334, 122), (390, 122), (390, 44), (448, 44)], narrow={"points": [(132, 138), (84, 138), (84, 225)]})
s.wire("tostop", "check", "stop", points=[(334, 122), (390, 122), (390, 200), (448, 200)], narrow={"points": [(208, 190), (256, 190), (256, 225)]})


def show(say, day, warn, stop, report, **drawn):
    orders, without = NIGHTS[day]
    step(say, s.draw(values={"day": f"{without:,} of {orders:,}", "warn": warn, "stop": stop, "report": report}, **drawn))


OFF = {"hidden": ["towarn", "tostop"]}
show("The orders of Wednesday 11 November: **3** of 44,000 have no country. The check has two limits.", "Wednesday", "not reached yet", "not reached yet", "up to Tuesday", now=["in", "check"], **OFF)
show("3 is more than 0 and not more than 400, so it is a **warning**: publish the day, and leave a note.", "Wednesday", "publish and note", "not reached", "up to Wednesday", now="towarn", filled={"warn": 1}, badges={"check": ("warning", "open")}, hidden=["tostop"], moves=[go("towarn", tag="3")])
show("The next day the shop's app has a new version, and **9,000** orders come without a country.", "Thursday", "not reached yet", "not reached yet", "up to Wednesday", now=["in", "check"], bad="day", **OFF)
show("That is more than 400, so it is an **error**: the load stops, and Thursday isn't published.", "Thursday", "also true", "stop the load", "up to Wednesday", bad=["tostop", "stop"], badges={"check": ("error", "bad")}, hidden=["towarn"], moves=[go("tostop", tag="9,000")])
