"""Ines holds seat B14 for ten minutes and doesn't pay. Nothing cleans up, and Jonas still gets it."""

from visuals import at, go, scene, step

HOLD = 10
seat = {"by": None, "until": 0}


def clock(minutes):
    return f"{minutes // 60}:{minutes % 60:02}"


def hold(who, now):
    """The one statement: take the seat if nobody has it, or if the hold on it has ended."""
    if seat["by"] is None or seat["until"] <= now:
        seat.update(by=who, until=now + HOLD)
        return True
    return False


s = scene(wide=(680, 270), narrow=(340, 396))
s.part("ines", "phone", at(230, 58, badge=(94, -22)), at(66, 150, badge=(0, -50)), name="Ines")
s.part("jonas", "phone", at(230, 190, badge=(94, 22)), at(274, 150, badge=(0, -50)), name="Jonas")
s.part("clock", "clock", at(66, 118, value=(0, 72)), at(140, 34, value=(68, 0)), name="Time")
s.part("seat", "block", at(560, 122, size=(180, 70), badge=(0, -56)), at(170, 320, size=(180, 70), badge=(0, 56)), name="Seat B14")
s.wire("a", "ines", "seat", points=[(256, 58), (400, 58), (400, 110), (462, 110)], narrow={"points": [(66, 210), (66, 242), (150, 242), (150, 277)]})
s.wire("b", "jonas", "seat", points=[(256, 190), (400, 190), (400, 134), (462, 134)], narrow={"points": [(274, 210), (274, 242), (190, 242), (190, 277)]})


def values(now, mark=None):
    text = "free" if seat["by"] is None else f"{seat['by']}, to {clock(seat['until'])}"
    return {"clock": clock(now), "seat": (text, mark) if mark else text}


now = 10 * 60 + 4
assert hold("Ines", now) and seat["until"] == 10 * 60 + 14
step(
    "10:04. Ines taps `B14`. The row gets her name and **an end time**.",
    s.draw(now="a", filled={"seat": 1}, values=values(now, "now"), badges={"ines": ("10 min", "done")}, moves=[go("a", tag="hold B14")]),
)
now = 10 * 60 + 8
assert not hold("Jonas", now)
step(
    "10:08. Jonas taps it too. The hold is still running, so he hears **no**.",
    s.draw(now="b", filled={"seat": 1}, values=values(now), badges={"seat": "held", "jonas": "taken"}, moves=[go("b", tag="hold B14", ms=1400)]),
)
now = 10 * 60 + 12
step(
    "10:12. Ines is still looking for her card. **The server hears nothing.**",
    s.draw(filled={"seat": 1}, values=values(now), badges={"seat": "held", "ines": "no payment"}),
)
now = 10 * 60 + 14
assert seat["until"] <= now
step(
    "10:14. The end time has passed. **Nothing runs**, and the row looks the same.",
    s.draw(open="seat", values=values(now, "now"), badges={"seat": ("counts as free", "done"), "ines": "no payment"}),
)
assert hold("Jonas", now) and seat["until"] == 10 * 60 + 24
step(
    "Jonas taps again and gets it. **The next buyer checks the time, so no job has to.**",
    s.draw(now="b", filled={"seat": 1}, values=values(now, "now"), badges={"jonas": ("10 min", "done"), "ines": ("hold over", "bad")}, moves=[go("b", tag="hold B14")]),
)
