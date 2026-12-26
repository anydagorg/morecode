"""Jonas's map of the hall is a moment old when he taps seat C7."""

from visuals import at, go, scene, step

COPY, ASK, INSIDE = 1, 2, 1_500
assert COPY + ASK == 3 and INSIDE // ASK == 750

s = scene(wide=(680, 290), narrow=(340, 432))
s.part("clock", "none", at(610, 40, value=(0, 26)), at(66, 386, value=(0, 26)), name="Time")
s.part("jonas", "phone", at(80, 136, value=(0, 72), badge=(0, -50)), at(60, 220, value=(0, 72), badge=(0, -50)), name="Jonas's map")
s.part("copy", "cache", at(370, 66, value=(94, 0)), at(236, 76, value=(0, 72)), name="Copy of the map")
s.part("seats", "database", at(560, 196, value=(0, 72), badge=(0, -50)), at(236, 338, value=(0, 72), badge=(0, 98)), name="Seats")
s.wire("look", "jonas", "copy", points=[(106, 126), (220, 126), (220, 66), (332, 66)], narrow={"points": [(60, 142), (60, 76), (198, 76)]})
s.wire("fresh", "seats", "copy", points=[(526, 186), (370, 186), (370, 130)], narrow={"points": [(236, 299), (236, 180)]})
s.wire("hold", "jonas", "seats", points=[(106, 146), (240, 146), (240, 214), (526, 214)], narrow={"points": [(60, 320), (60, 350), (202, 350)]})

step(
    "Every second a **copy of the map** is made. Jonas's app asks for it every 2 seconds.",
    s.draw(
        now=["look", "fresh"], back="look", filled={"copy": 3}, values={"clock": "10:11:00", "jonas": "C7 free", "copy": "C7 free", "seats": "C7 free"},
        moves=[go("fresh", "-look", tag="all seats", ms=2400)],
    ),
)
step(
    "10:11:01. Someone else holds `C7`. The copy hears of it, but **not yet Jonas**.",
    s.draw(
        now="fresh", filled={"copy": 3}, values={"clock": "10:11:01", "jonas": ("C7 free", "bad"), "copy": "C7 held", "seats": ("C7 held", "now")},
        moves=[go("fresh", tag="C7 held", ms=1600)],
    ),
)
step(
    "He taps `C7`. A hold **goes to the database**, which knows better and says no.",
    s.draw(
        now="hold", filled={"copy": 3}, values={"clock": "10:11:01", "jonas": ("C7 free", "bad"), "copy": "C7 held", "seats": "C7 held"},
        badges={"jonas": ("C7 is gone", "bad")}, moves=[go("hold", tag="hold C7", round=True, ms=2200)],
    ),
)
step(
    "10:11:02. His map is fresh again. **A map may be 3 seconds old, a hold never is.**",
    s.draw(
        now="look", back="look", filled={"copy": 3}, values={"clock": "10:11:02", "jonas": ("C7 held", "now"), "copy": "C7 held", "seats": "C7 held"},
        moves=[go("look", tag="map?", round=True, ms=1800)],
    ),
)
