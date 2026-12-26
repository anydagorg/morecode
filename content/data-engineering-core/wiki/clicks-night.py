"""One click of Ella's, from her phone to the numbers of the next morning."""

from visuals import at, go, scene, step

s = scene(wide=(680, 290), narrow=(340, 450))
s.part("app", "phone", at(60, 66), at(56, 60), name="Ella's app")
s.part("log", "queue", at(240, 66, badge=(0, -48)), at(186, 60, badge=(0, -46)), name="Topic", note="clicks")
s.part("load", "server", at(400, 66), at(296, 60), name="Loader")
s.part("clock", "clock", at(60, 216, value=(0, 40)), at(56, 196, value=(0, 40)))
s.part("clicks", "block", at(576, 66, size=(180, 70), badge=(-22, 48)), at(236, 204, size=(188, 64), badge=(24, 46)), name="clicks")
s.part("sessions", "block", at(486, 216, size=(190, 70), badge=(0, 50)), at(236, 312, size=(188, 64), badge=(28, 46)), name="sessions")
s.part("days", "block", at(236, 216, size=(190, 70), badge=(0, 50)), at(236, 410, size=(188, 64)), name="funnel_days")
s.wire("send", "app", "log")
s.wire("take", "log", "load")
s.wire("add", "load", "clicks", points=[(434, 66), (484, 66)], narrow={"points": [(296, 118), (296, 170)]})
s.wire("cut", "clicks", "sessions", points=[(640, 103), (640, 216), (583, 216)], narrow={"points": [(170, 238), (170, 278)]})
s.wire("count", "sessions", "days", points=[(389, 216), (333, 216)], narrow={"points": [(170, 346), (170, 376)]})
VALUES = {"clicks": "to 19:00", "sessions": "to Wednesday", "days": "to Wednesday"}


def show(say, time, values=None, **drawn):
    VALUES.update(values or {})
    step(say, s.draw(values=VALUES | {"clock": time}, **drawn))


show("Thursday 3 December. Ella opens the pen's page. Her app gives the click **a number**, 801.", "Thu 19:02", now="send", badges={"log": "801"}, moves=[go("send", tag="801")])
show("Once an hour the loader adds what is new, **to the day of the click**. It leaves out a number it has.", "Thu 20:00", {"clicks": "to 20:00"}, now=["take", "add"], badges={"clicks": ("801 added", "done")}, moves=[go("take", "add", tag="801", ms=2200)])
show("After the 02:00 load, the nightly run marks the robots in `clicks`. **They stay in the table**.", "Fri 02:05", {"clicks": "to Fri 02:00"}, now="clicks", badges={"clicks": ("robots marked", "done")})
show("Then it cuts the **last three days** into sessions again, and replaces those days as a whole.", "Fri 02:15", {"sessions": "to Thursday"}, now="cut", badges={"sessions": ("3 days replaced", "done")}, moves=[go("cut", tag="3 days")])
show("The same three days are added up. The report is ready long before 07:00.", "Fri 02:20", {"days": "to Thursday"}, now="count", moves=[go("count", tag="3 days")])
