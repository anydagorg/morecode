"""Pads on one day in the shops and on the web: joined row by row, and added up first."""

from visuals import column, records, still

SHOPS, WEB = [6, 9, 3], [12, 15]
joined = [(a, b) for a in SHOPS for b in WEB]
wrong = (sum(a for a, _ in joined), sum(b for _, b in joined))
assert len(joined) == 6 and wrong == (36, 81) and sum(wrong) == 117
right = (sum(SHOPS), sum(WEB))
assert right == (18, 27) and sum(right) == 45

still(
    "Joined line by line, each sale counts two or three times. Add up each table first, then join.",
    column(
        records(["sold in", "€"], [["shops", v] for v in SHOPS] + [["web", v] for v in WEB]),
        title="A few rows", note="Pads on 12 November: 3 rows in shop_sales, 2 in sales.",
    ),
    column(
        records(["product", "shops", "web"], [["pads", a, b] for a, b in joined] + [["sum", wrong[0], wrong[1]]], bad=6),
        title="Joined first", note="3 × 2 = 6 rows, and €117.",
    ),
    column(
        records(["product", "shops", "web"], [["pads", right[0], right[1]]], done=0),
        title="Added up first", note="One row each, and €45.",
    ),
)
