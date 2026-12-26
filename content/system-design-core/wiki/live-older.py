"""Ivy joins at comment 90: where the comments before and after that come from."""

from visuals import at, column, scene, still

LAST, PAGE = 90, 20
first = LAST - PAGE + 1
assert (first, first - PAGE, first - 1) == (71, 51, 70)
PARTS = [("1 to 50", "asked for later"), (f"{first - PAGE} to {first - 1}", f"before={first}"), (f"{first} to {LAST}", "on joining"), ("91, 92…", "live")]

s = scene(wide=(680, 240), narrow=(340, 296))
for i, (name, _) in enumerate(PARTS):
    s.part(f"b{i}", "block", at(85 + i * 170, 42, size=(150, 64)), at(96, 40 + i * 72, size=(172, 60)), name=name)
s.part("db", "database", (170, 178), (292, 70), name="Database")
s.part("live", "server", (510, 178), (292, 206), name="Live server")
for i in range(4):
    x, y = 85 + i * 170, 40 + i * 72
    a, mid, small = ("db", 170, 70) if i < 2 else ("live", 510, 206)
    side = 1 if i % 2 else -1
    s.wire(
        f"w{i}", a, f"b{i}", points=[(mid + side * 34, 178), (x, 178), (x, 82)],
        narrow={"points": [(258, small + side * 10), (222, small + side * 10), (222, y), (190, y)]},
    )
still(
    "Ivy joins when comment 90 is the newest. One stream brings 71, 72 and so on.",
    column(s.draw(now=["w2", "w3"], filled={"b2": 1, "b3": 1}, values={f"b{i}": note for i, (_, note) in enumerate(PARTS)})),
)
