"""An order placed half an hour after midnight in Berlin is on the day before in UTC."""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from visuals import at, go, scene, step

HERE = datetime(2026, 11, 2, 0, 30, tzinfo=ZoneInfo("Europe/Berlin"))
UTC = HERE.astimezone(timezone.utc)
assert (UTC.day, UTC.hour, UTC.minute) == (1, 23, 30)
assert HERE.strftime("%A") == "Monday" and UTC.strftime("%A") == "Sunday"

s = scene(wide=(680, 240), narrow=(340, 240))
s.part("order", "block", at(340, 44, size=(220, 56)), at(170, 44, size=(220, 56)), name="order 5207")
s.part("utc", "block", at(170, 188, size=(220, 56)), at(84, 188, size=(152, 56)), name="days in UTC")
s.part("berlin", "block", at(510, 188, size=(220, 56)), at(256, 188, size=(152, 56)), name="days in Berlin")
s.wire("to_utc", "order", "utc", points=[(280, 80), (280, 116), (170, 116), (170, 152)], narrow={"points": [(120, 80), (120, 116), (84, 116), (84, 152)]})
s.wire("to_berlin", "order", "berlin", points=[(400, 80), (400, 116), (510, 116), (510, 152)], narrow={"points": [(220, 80), (220, 116), (256, 116), (256, 152)]})


def show(say, order, utc="not counted", berlin="not counted", **drawn):
    step(say, s.draw(values={"order": order, "utc": utc, "berlin": berlin}, **drawn))


show("A customer in Berlin orders at **00:30** on Monday 2 November.", "Mon 00:30 Berlin", filled={"order": 1})
show("The database keeps the moment itself, often written in UTC: **Sunday** 1 November, 23:30.", "Sun 23:30 UTC", filled={"order": 1})
show("A report that cuts days at midnight UTC counts the order on **Sunday**.", "Sun 23:30 UTC", utc="Sun 1 Nov", filled={"order": 1, "utc": 1}, moves=[go("to_utc", tag="Sunday")])
show(
    "One that cuts them at Berlin's midnight counts it on **Monday**. One order, two days.",
    "Sun 23:30 UTC", utc="Sun 1 Nov", berlin="Mon 2 Nov", filled={"order": 1, "utc": 1, "berlin": 1}, moves=[go("to_berlin", tag="Monday")],
)
