"""One night, two ways to copy the orders: the whole table, or only what changed."""

from visuals import at, column, scene, still

ORDERS, CHANGED, ROW = 40_000_000, 120_000, 250
assert ORDERS * ROW == 10e9 and CHANGED * ROW == 30e6


def way(title, note, width, label, rows, **marks):
    s = scene(wide=(320, 134))
    s.part("shop", "database", at(46, 56, value=(4, 64)), name="Shop")
    s.part("copy", "table", at(270, 56, value=(-4, 64)), name="Warehouse")
    s.wire("go", "shop", "copy", label=label, width=width, points=[(90, 56), (220, 56)], label_at=(136, 60.5) if width > 20 else (132, 46))
    return column(s.draw(values={"shop": "40M orders", "copy": rows}, **marks), title=title, note=note)


still(
    "One night at Quillby: the same table, copied in two ways.",
    way("Full copy", "All 40 million orders, changed or not.", 30, "10 GB", "gets 40M"),
    way("Incremental", "The 120,000 orders that changed that day.", 2, "30 MB", "gets 120,000", now="go"),
)
