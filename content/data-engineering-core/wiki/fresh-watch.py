"""Five things to watch, on the morning when every task was green."""

from visuals import at, column, scene, still

THURSDAY = 43_000
LOW, HIGH = THURSDAY * 90 // 100, THURSDAY * 110 // 100
assert (LOW, HIGH) == (38_700, 47_300)
WATCHED = [
    ("fresh", "Freshness", "age of newest order", "8 h at most", "29 h", False),
    ("volume", "Volume", "orders of the day", f"{LOW:,} to {HIGH:,}", "0", False),
    ("time", "Run time", "from start to end", "20 to 80 min", "4 min", False),
    ("fail", "Failures", "tasks that failed", "0", "0", True),
    ("cost", "Cost", "of one night", "€4 at most", "€1", True),
]
s = scene(wide=(680, 352), narrow=(340, 474))
s.part("h1", "none", at(330, 14), at(88, 14), name="Should be")
s.part("h2", "none", at(560, 14), at(252, 14), name="That Friday")
for i, (id, name, note, usual, found, _) in enumerate(WATCHED):
    y, slim = 62 + i * 63, 44 + i * 88
    s.part(id, "none", at(100, y - 9), at(170, slim), name=name, note=note)
    s.part(f"{id}u", "block", at(330, y, size=(200, 50)), at(88, slim + 48, size=(164, 40)), name=usual)
    s.part(f"{id}f", "block", at(560, y, size=(200, 50), badge=(74, -25)), at(252, slim + 48, size=(148, 40), badge=(46, 0)), name=found)

still(
    "The same Friday at 07:00, as five measures see it. Three are out of their range, and the failed tasks are not among them.",
    column(s.draw(badges={f"{id}f": ("ok", "done") if fine else ("look", "bad") for id, *_, fine in WATCHED})),
)
