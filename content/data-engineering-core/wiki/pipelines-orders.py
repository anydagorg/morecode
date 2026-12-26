"""Quillby's `orders` table: the numbers the lessons of Pipelines go on using."""

from visuals import at, column, scene, still

NEW, DAYS, ROW = 40_000, 1_000, 250  # orders a day, days, and assumed bytes for each order
CHANGES = 3  # placed, shipped, delivered, each on a day of its own
assert NEW * DAYS == 40_000_000 and NEW * DAYS * ROW == 10e9
assert NEW * CHANGES == 120_000 and NEW * CHANGES * ROW == 30e6

s = scene(wide=(680, 112), narrow=(340, 330))
FIGURES = [("new", "person", "40,000", "new orders a day", 28), ("changed", "file", "120,000", "changed a day, 30 MB", 238), ("table", "table", "40M", "orders kept, 10 GB", 490)]
for i, (id, icon, figure, what, x) in enumerate(FIGURES):
    s.part(id, icon, at(x, 74, 0.9, beside=True), at(60, 42 + i * 120, 0.9, beside=True), name=figure, note=what, big=True)
s.wire("three", "new", "changed", label="× 3", points=[(140, 34), (222, 34)], label_at=(168, 22), narrow={"points": [(60, 78), (60, 126)], "label_at": (76, 106)})
still(
    "An order changes on three days: placed, shipped, delivered. The table keeps 1,000 days of orders.",
    column(s.draw(now="three")),
)
