"""Sana drives across the map: her dot changes cells, and her one row is written over."""

from visuals import at, go, scene, step

COLS, EVERY = 4, 4
MINUTES = 4
updates = MINUTES * 60 // EVERY
assert updates == 60
assert 2 / (MINUTES / 60) == 30  # a cell of 2 km in 4 minutes, in km/h
WAY = [9, 10, 11, 7]

s = scene(wide=(680, 226), narrow=(340, 336))
for n in range(1, 13):
    row, col = divmod(n - 1, COLS)
    s.part(f"c{n}", "block", at(56 + col * 108, 39 + row * 74, size=(100, 66)), at(44 + col * 84, 32 + row * 64, size=(76, 56)), name=f"{n}")
s.part("store", "cache", at(588, 92, value=(0, 72)), at(110, 278, value=(140, 0)), name="Positions")
s.wire("save", "c8", "store", points=[(438, 92), (550, 92)], narrow={"points": [(110, 196), (110, 240)]})
for a, b in zip(WAY, WAY[1:]):
    ends = {}
    for layout in s.places:
        ends[layout] = [(s.places[layout][f"c{n}"]["x"], s.places[layout][f"c{n}"]["y"]) for n in (a, b)]
    s.wire(f"to{b}", f"c{a}", f"c{b}", points=ends["wide"], plain=True, through=(f"c{a}", f"c{b}"), narrow={"points": ends["narrow"]})

rows = {}


def draw(cell, **more):
    rows["Sana"] = cell
    assert len(rows) == 1
    values = {f"c{n}": "·" for n in range(1, 13)} | {f"c{cell}": "Sana", "store": (f"Sana: cell {cell}", "now")}
    return s.draw(filled={f"c{cell}": 1, "store": 1}, values=values, **more)


step("The map is cut into cells of 2 km. At 22:28 Sana is free and in **cell 9**.", draw(9))
step(
    "**Every 4 seconds** her phone sends where she is. The store writes it down.",
    draw(9, now="save", moves=[go("save", tag="position")]),
)
step(
    "22:32, cell 10. The new position **replaces** the old one.",
    draw(10, now="save", moves=[go("to10", ms=2200), go("save", tag="position", ms=2200)]),
)
step(
    f"22:36, cell 11. {updates} more updates, and still **one row** for Sana.",
    draw(11, now="save", moves=[go("to11", ms=2200), go("save", tag="position", ms=2200)]),
)
step(
    "22:40, cell 7. A search can now read a few cells, and **never the whole city**.",
    draw(7, now="save", moves=[go("to7", ms=2200), go("save", tag="position", ms=2200)]),
)
