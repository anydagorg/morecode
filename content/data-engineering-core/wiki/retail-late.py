"""Ghent's till 2 sends Thursday's file on Saturday, and Thursday is built again."""

from datetime import date

from visuals import at, go, scene, step

TILLS, DAY, LINES, EACH = 800, 1_500_000, 375, 5
MISSING = LINES * EACH
assert DAY // TILLS == MISSING == 1_875 and DAY - MISSING == 1_498_125
assert (date(2026, 11, 12).weekday(), date(2026, 11, 14).weekday()) == (3, 5)

s = scene(wide=(680, 236), narrow=(340, 400))
s.part("till", "balancer", at(66, 84, badge=(0, -46)), at(70, 60, badge=(0, -46)), name="Till 2, Ghent", note="375 lines")
s.part("raw", "file", at(258, 84, badge=(0, -46), value=(0, 82)), at(256, 60, badge=(0, -46), value=(0, 82)), name="Raw files", note="of Thursday")
s.part("thu", "block", at(538, 84, size=(236, 64), badge=(0, 48)), at(170, 226, size=(236, 64), badge=(0, 48)), name="Thu 12 Nov")
s.part("sat", "block", at(538, 190, size=(236, 64)), at(170, 342, size=(236, 64)), name="Sat 14 Nov")
s.wire("send", "till", "raw")
s.wire("load", "raw", "thu", points=[(290, 84), (412, 84)], narrow={"points": [(200, 134), (200, 186)]})
SHORT, FULL = "€1,498,125", "€1,500,000"
LATER = {"sat": "not loaded yet"}
step("Thursday, 22:00. The line in Ghent is down, and **till 2 can't send** its day.", s.draw(bad="send", hidden="load", values={"raw": "799 files", "thu": "not loaded yet"} | LATER, badges={"till": ("offline", "bad")}))
step(
    "Friday, 02:00. Thursday is loaded all the same, and the report says **799 of 800 tills**.",
    s.draw(now="load", bad="send", values={"raw": "799 files", "thu": SHORT} | LATER, badges={"till": ("offline", "bad"), "thu": ("799 of 800", "bad")}, moves=[go("load", tag="799 files")]),
)
step(
    "Saturday, 09:00. The line is back, and **Thursday's file arrives**.",
    s.draw(now="send", hidden="load", values={"raw": "800 files", "thu": SHORT} | LATER, badges={"thu": ("799 of 800", "bad"), "raw": ("new", "now")}, moves=[go("send", tag="12 Nov")]),
)
step(
    "Its receipts are of the 12th, so it changes **Thursday**, and not the day on which it arrived.",
    s.draw(now="thu", hidden="load", values={"raw": "800 files", "thu": SHORT} | LATER, badges={"thu": ("build again", "now")}),
)
step(
    "Thursday is **built again from all 800 files**. Do it twice, and it is still €1,500,000.",
    s.draw(now="load", values={"raw": "800 files", "thu": FULL} | LATER, badges={"thu": ("800 of 800", "done")}, moves=[go("load", tag="800 files")]),
)
