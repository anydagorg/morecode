"""The last ten minutes of the Harbour Cup, with 200 boxes and then with 360."""

from visuals import at, go, scene, step

COME, RUN, EACH = 100, 3, 4_000  # submissions a second, seconds for each, and what one pile stands for


def waiting(boxes, minutes):
    """How many wait after so many minutes, and for how many seconds the last of them."""
    left = max(0, (COME - boxes / RUN) * minutes * 60)
    return round(left), round(left / (boxes / RUN))


assert waiting(200, 2) == (4_000, 60)
assert waiting(200, 10) == (20_000, 300)
assert waiting(360, 10) == (0, 0) and 360 / RUN == 120
assert COME * RUN == 300 and round(200 / RUN) == 67

s = scene(wide=(690, 320), narrow=(340, 456))
s.part("clock", "clock", at(60, 40, 0.8, value=(62, 0)), at(40, 36, 0.8, value=(58, 0)))
s.part("people", "person", at(60, 150, value=(0, 72)), at(56, 122, value=(0, 72)), name="24,000 people")
s.part("line", "queue", at(320, 150, value=(0, 72)), at(236, 122, value=(0, 72)), name="Queue")
s.part("boxes", "server", at(610, 150, value=(0, 72), badge=(0, -56)), at(170, 372, value=(0, 72), badge=(92, 0)), name="Boxes")
s.part("room", "none", at(320, 256), at(170, 232), name="Each block is 4,000")
piles = [f"p{i}" for i in range(5)]
for i, id in enumerate(piles):
    s.part(id, "block", at(196 + i * 62, 294, size=(52, 28)), at(58 + i * 56, 264, size=(46, 28)))
s.wire("come", "people", "line", points=[(90, 150), (270, 150)], narrow={"points": [(86, 122), (186, 122)]})
s.wire("go", "line", "boxes", points=[(370, 150), (576, 150)], narrow={"points": [(286, 122), (326, 122), (326, 310), (170, 310), (170, 332)]})


def moment(clock, boxes, minutes, mark=None, **more):
    count, _ = waiting(boxes, minutes)
    return s.draw(
        values={"clock": clock, "people": "100 a second", "line": (f"{count:,} wait", mark) if mark else f"{count:,} wait", "boxes": f"{round(boxes / RUN)} a second"},
        badges={"boxes": f"{boxes} boxes"}, filled=dict.fromkeys(piles[: count // EACH], 1), **more,
    )


step(
    "19:50, the last ten minutes. **100 come a second**, and 200 boxes finish 67.",
    moment("19:50", 200, 0, now=["come", "go"], moves=[go("come", tag="100", ms=1600), go("go", tag="67", ms=1600)]),
)
step(
    "19:52. The rest **wait in the queue**: 4,000 already, and a minute for the last one.",
    moment("19:52", 200, 2, now="come", moves=[go("come", tag="100", ms=1400)]),
)
step(
    "20:00. Now 20,000 wait. Nothing is lost, but the last verdict takes **5 minutes**.",
    moment("20:00", 200, 10, "bad", now="come", moves=[go("come", tag="100", ms=1400)]),
)
step(
    "The same rush with **360 boxes**, started before the contest. They finish 120.",
    moment("19:50", 360, 0, now="go", moves=[go("come", tag="100", ms=1600), go("go", tag="100", ms=1600)]),
)
step(
    "20:00, and nobody waits. **100 a second × 3 seconds = 300 boxes, plus spares.**",
    moment("20:00", 360, 10, "done"),
)
