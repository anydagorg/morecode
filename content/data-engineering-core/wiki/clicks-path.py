"""One normal day of visits, step by step: where people leave the shop."""

from visuals import bars, column, still

STEPS = [("Sessions", 1_008_000), ("Opened a product", 720_000), ("Put one in the basket", 120_000), ("Began the checkout", 54_000), ("Ordered", 36_000)]
counts = [n for _, n in STEPS]
assert counts == sorted(counts, reverse=True)
assert counts[2] * 6 == counts[1] and counts[4] * 3 == counts[3] * 2

still(
    "A normal day, with assumed numbers. Five in six who open a product leave without filling a basket.",
    column(bars(*((name, n, f"{n:,}", ["browser", "file", "table", "shield", "database"][i], *(["now"] if i == 2 else [])) for i, (name, n) in enumerate(STEPS)))),
)
