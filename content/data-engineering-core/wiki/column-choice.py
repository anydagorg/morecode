"""Quillby's two stores, and the work each of them gets."""

from visuals import at, column, scene, still

s = scene(wide=(680, 216), narrow=(340, 452))
JOBS = [
    ("order", "Place an order", 0, 0), ("show", "Show one order", 0, 1),
    ("sum", "Sales by country", 1, 0), ("best", "Best sellers", 1, 1),
]
s.part("row", "database", (258, 96), at(170, 150, beside=True), name="Row store", note="the shop")
s.part("col", "table", (422, 96), at(170, 284, beside=True), name="Column store", note="the warehouse")
for id, name, side, n in JOBS:
    s.part(
        id, "block", at([86, 594][side], 48 + n * 112, size=(156, 58)), at(86 + n * 168, [40, 410][side], size=(156, 58)),
        name=name,
    )
    store = ["row", "col"][side]
    edge, turn, face = [(172, 198, 224), (508, 484, 462)][side]
    spot = 84 + n * 24
    s.wire(
        f"w{id}", id, store, points=[(edge, 48 + n * 112), (turn, 48 + n * 112), (turn, spot), (face, spot)],
        narrow={"points": [(86 + n * 168, [77, 373][side]), (86 + n * 168, [94, 344][side]), (158 + n * 24, [94, 344][side]), (158 + n * 24, [111, 316][side])]},
    )
s.wire("copy", "row", "col", label="batches", label_at=(310, 84), narrow={"points": [(170, 189), (170, 252)], "label_at": (184, 224)})
still(
    "Quillby has both. The shop works in the row store, and new sales go on to the column store.",
    column(
        s.draw(
            now="copy",
            values={"order": "adds 3 rows", "show": "reads 3 rows", "sum": "2 of 20 columns", "best": "2 of 20 columns"},
        )
    ),
)
