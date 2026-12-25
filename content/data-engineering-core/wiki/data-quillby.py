"""Quillby's size: the numbers the lessons of Foundations go on using."""

from visuals import at, column, scene, still

ORDERS, PRODUCTS, DAYS, COLUMNS, VALUE = 40_000, 2.5, 1_000, 20, 8
assert ORDERS * PRODUCTS == 100_000 and ORDERS * PRODUCTS * DAYS == 100_000_000
assert ORDERS * PRODUCTS * DAYS * COLUMNS * VALUE == 16e9

s = scene(wide=(680, 112), narrow=(340, 330))
FIGURES = [("orders", "person", "40,000", "orders a day", 28, 82), ("sales", "file", "100,000", "sales a day", 258, 72), ("table", "table", "100M", "sales kept, 16 GB", 500, 76)]
for i, (id, icon, figure, what, x, _) in enumerate(FIGURES):
    s.part(id, icon, at(x, 74, 0.9, beside=True), at(60, 42 + i * 120, 0.9, beside=True), name=figure, note=what, big=True)
s.wire("each", "orders", "sales", label="× 2.5", points=[(150, 40), (232, 40)], label_at=(170, 28), narrow={"points": [(60, 78), (60, 126)], "label_at": (76, 106)})
s.wire("days", "sales", "table", label="× 1,000 days", points=[(330, 40), (466, 40)], label_at=(350, 28), narrow={"points": [(60, 198), (60, 246)], "label_at": (76, 226)})
still(
    "An order has 2.5 products on average, and each is one sale. The `sales` table keeps 1,000 days of them.",
    column(s.draw(now=["each", "days"])),
)
