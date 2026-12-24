"""Eighty thousand people, four thousand seats, and a door that lets them in by groups of 500."""

import math

from visuals import at, go, scene, step

PEOPLE, SEATS, GROUP, EVERY, OPENS = 80_000, 4_000, 500, 5, 10 * 60
# We assume that half of a group buys, two seats each.
GROUPS = SEATS // (GROUP // 2 * 2)
assert GROUPS == 8


def clock(minutes):
    return f"{minutes // 60}:{minutes % 60:02}"


def group(number):
    return math.ceil(number / GROUP)


def enters(g):
    return clock(OPENS + (g - 1) * EVERY)


JONAS = 730
assert (group(JONAS), enters(2), enters(GROUPS)) == (2, "10:05", "10:35")
inside, rest = GROUPS * GROUP, PEOPLE - GROUPS * GROUP
assert (inside, rest) == (4_000, 76_000)

s = scene(wide=(680, 376), narrow=(340, 476))
s.part("jonas", "phone", at(84, 48, value=(66, 0)), at(40, 44, value=(0, 72)), name="Jonas")
s.part("door", "shield", at(330, 48, value=(100, 0)), at(170, 44, value=(0, 72)), name="Waiting room")
s.part("hall", "table", at(626, 48), at(300, 44), name="Seats")
for g in range(1, GROUPS + 1):
    row, col = divmod(g - 1, 4)
    r2, c2 = divmod(g - 1, 2)
    s.part(f"g{g}", "block", at(91 + col * 166, 164 + row * 76, size=(150, 60)), at(88 + c2 * 164, 170 + r2 * 62, size=(152, 56)), name=f"{(g - 1) * GROUP + 1:,} to {g * GROUP:,}")
s.part("rest", "block", at(340, 322, size=(648, 56)), at(170, 442, size=(316, 56)), name=f"{inside + 1:,} to {PEOPLE:,}")
s.wire("ask", "jonas", "door", points=[(204, 48), (296, 48)], narrow={"points": [(66, 36), (136, 36)]})
s.wire("pass", "door", "hall", points=[(504, 48), (584, 48)], narrow={"points": [(204, 36), (258, 36)]})
ids = [f"g{g}" for g in range(1, GROUPS + 1)]
times = {f"g{g}": enters(g) for g in range(1, GROUPS + 1)}


likely = {"rest": "a seat? unlikely"}


def door(g, mark="now"):
    return {"door": (f"door: {g * GROUP:,}" if g else "closed", mark)}


mine = {"jonas": f"no. {JONAS}"} | times | likely
step(
    f"10:00. **A draw gives each of the {PEOPLE:,} people a number.** Jonas gets {JONAS}.",
    s.draw(values=door(0, None) | mine | {"jonas": (f"no. {JONAS}", "now")}, hidden="pass"),
)
step(
    f"The door opens to **number {GROUP}**. The first group can pick seats.",
    s.draw(now="pass", filled={"g1": 1}, values=door(1) | mine, moves=[go("pass", tag="500")]),
)
step(
    "Jonas's page reads the door's number and tells him: **next group, 10:05**.",
    s.draw(now=["ask", "g2"], values=door(1, None) | mine, filled={"g1": 1}, moves=[go("ask", tag="door?", round=True, ms=1800)]),
)
step(
    "10:05. The door moves to 1,000. Jonas is in, with a **pass for 15 minutes**.",
    s.draw(now=["ask", "pass"], filled={"g1": 1, "g2": 1}, values=door(2) | mine, moves=[go("ask", "pass", tag="pass", ms=2200)]),
)
step(
    "By 10:35 eight groups have been in. **The rest knew early that it was unlikely.**",
    s.draw(filled=dict.fromkeys(ids, 1), values=door(GROUPS) | mine | {"rest": f"{rest:,} people"}),
)
