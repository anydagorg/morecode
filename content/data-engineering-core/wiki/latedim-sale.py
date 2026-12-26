"""A sale made at a school fair arrives three days late, after the customer's row has changed."""

from datetime import date

from visuals import at, go, scene, step

FIRST, CHANGED, NEVER = date(2024, 1, 1), date(2026, 11, 5), date(9999, 12, 31)
SOLD, ARRIVED = date(2026, 11, 3), date(2026, 11, 6)
ROWS = [(7, "private", FIRST, CHANGED), (21, "teacher", CHANGED, NEVER)]


def version(day):
    found = [key for key, _, start, end in ROWS if start <= day < end]
    assert len(found) == 1
    return found[0]


assert (ARRIVED - SOLD).days == 3 and version(SOLD) == 7 and version(ARRIVED) == 21

s = scene(wide=(680, 262), narrow=(340, 330))
s.part("till", "server", at(52, 68), at(36, 36, 0.9, beside=True), name="Fair's till")
s.part("sale", "block", at(78, 196, size=(132, 60), badge=(0, 44)), at(264, 36, size=(140, 60), badge=(0, 44)), name="Ben, 3 Nov")
s.wire("send", "till", "sale", points=[(52, 130), (52, 156)], narrow={"points": [(166, 36), (186, 36)]})
NAMES = ["key, type", "from", "to, not incl."]
for r, (key, kind, start, end) in enumerate(ROWS):
    for c, name in enumerate(NAMES):
        s.part(f"v{r}{c}", "block", at([296, 446, 586][c], 70 + r * 80, size=([150, 124, 124][c], 60)), at([60, 166, 276][c], 140 + r * 74, size=([112, 92, 120][c], 60)), name=name)


def shown(day):
    return "9999" if day == NEVER else f"{day.day} {day:%b %y}"


VALUES = {f"v{r}{c}": value for r, (key, kind, start, end) in enumerate(ROWS) for c, value in enumerate([f"{key}, {kind}", shown(start), shown(end)])}
CELLS = [list(VALUES)[i : i + 3] for i in (0, 3)]


def show(say, sale, on=(), **drawn):
    step(say, s.draw(values=VALUES | {"sale": sale}, hidden=[w for w in ("send",) if w not in on], now=list(on), **drawn))


show("Ben's account became a teacher's on **5 November**: two rows for one customer.", "not here yet")
show("On 6 November the till of a school fair uploads a sale Ben made on **3 November**.", "key ?", ["send"], moves=[go("send", tag="3 Nov", ms=1400)])
show("The newest row says **teacher**, key 21. On 3 November Ben was not one yet.", "key 21", filled=dict.fromkeys(CELLS[1], 1), badges={"sale": ("wrong", "bad")})
show("So look up the row that held on **3 November**, before 5 November: **key 7**.", "key 7", filled=dict.fromkeys(CELLS[0], 1), badges={"sale": ("right", "done")})
