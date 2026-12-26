"""The tables behind "revenue by category and country": seven in the shop's database, three in the star."""

from visuals import at, column, scene, still

SHOP = {"countries": (80, 30), "addresses": (80, 102), "customers": (80, 174), "orders": (80, 246), "order_lines": (240, 246), "products": (240, 174), "categories": (240, 102)}
HOLDS = {"countries": "Germany", "addresses": "street, city", "customers": "Ana", "orders": "1042, 2 Nov", "order_lines": "2 pens, €30", "products": "Fountain pen", "categories": "Pens"}
JOINS = [("order_lines", "orders"), ("orders", "customers"), ("customers", "addresses"), ("addresses", "countries"), ("order_lines", "products"), ("products", "categories")]
STAR = {"sales": (160, 174), "product": (240, 30), "customer": (80, 30)}
assert len(JOINS) == len(SHOP) - 1 == 6


def tables(places, holds, wires, full, **words):
    s = scene(wide=(320, max(y for _, y in places.values()) + 32))
    for name, (x, y) in places.items():
        s.part(name, "block", at(x, y, size=(138, 54)), name=name)
    for i, (a, b, points) in enumerate(wires):
        s.wire(f"w{i}", a, b, points=points, plain=True)
    return column(s.draw(values=holds, filled=dict.fromkeys(full, 1)), **words)


def between(a, b):
    (x, y), (x2, y2) = SHOP[a], SHOP[b]
    return [(x - 73, y), (x2 + 73, y2)] if y == y2 else [(x, y - 30), (x2, y2 + 30)]


still(
    "Revenue by category and country, asked in both. The full box holds the numbers to add up.",
    tables(
        SHOP, HOLDS, [(a, b, between(a, b)) for a, b in JOINS], ["order_lines"],
        title="The shop's database", note="7 tables, 6 joins. A new address changes one row.",
    ),
    tables(
        STAR, {"sales": "2 pens, €30", "product": "pen, in Pens", "customer": "Ana, Germany"},
        [("sales", "customer", [(120, 142), (120, 102), (80, 102), (80, 62)]), ("sales", "product", [(200, 142), (200, 102), (240, 102), (240, 62)])], ["sales"],
        title="The star", note="3 tables, 2 joins. The words are ready to group by.",
    ),
)
