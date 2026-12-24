"""Two calls and three answers: what is free, a booking, and a booking that came too late."""

from visuals import at, column, scene, still

CALLS = [
    ("GET /v1/rooms", "hotel, dates", "200 OK", "kinds, prices"),
    ("POST /v1/bookings", "stay and a key", "201 Created", "number 61502"),
    ("POST /v1/bookings", "stay and a key", "409 Conflict", "Friday is full"),
]
s = scene(wide=(680, 252), narrow=(340, 268))
values = {}
for i, (ask, sent, answer, back) in enumerate(CALLS):
    y, small = 40 + i * 86, 40 + i * 94
    s.part(f"ask{i}", "block", at(180, y, size=(190, 62)), at(82, small, size=(154, 62)), name=ask)
    s.part(f"answer{i}", "block", at(500, y, size=(190, 62)), at(266, small, size=(138, 62)), name=answer)
    s.wire(f"w{i}", f"ask{i}", f"answer{i}")
    values |= {f"ask{i}": sent, f"answer{i}": back}
still(
    "One call reads and one books. The answer is a number, or the night that is full.",
    column(s.draw(now=["w0", "w1"], open="w2", filled={"answer1": 1}, values=values)),
)
