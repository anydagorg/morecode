"""One row of `sales`, two pens of order 1042, and the dimension row that each of its keys leads to."""

from datetime import date

from visuals import at, column, scene, still

assert date(2026, 11, 2).strftime("%a") == "Mon"
# The fact table's cells, two to a line. A key leads to a dimension: its name, what it says and its side.
CELLS = [
    [("date_key", "20261102", ("date", "Mon 2 Nov 2026")), ("product_key", "71", ("product", "pen, in Pens"))],
    [("order_number", "1042", None), ("quantity", "2", None)],
    [("revenue", "€30", None), ("cost", "€18", None)],
    [("customer_key", "8", ("customer", "Ana, Germany")), ("promotion_key", "0", ("promotion", "none"))],
]
s = scene(wide=(680, 260), narrow=(340, 390))
s.part("title", "none", (340, 14), at(170, 82), name="one row of sales")
values, facts = {}, {}
for r, line in enumerate(CELLS):
    for c, (name, value, leads) in enumerate(line):
        x, y = 280 + c * 120, 54 + r * 58
        slim_x, slim_y = 88 + c * 164, 122 + r * 56
        s.part(name, "block", at(x, y, size=(116, 54)), at(slim_x, slim_y, size=(160, 52)), name=name)
        values[name] = value
        if leads:
            table, says = leads
            below = r > 0
            s.part(table, "block", at([83, 597][c], y, size=(158, 54)), at(slim_x, 362 if below else 28, size=(156, 52)), name=table)
            values[table] = says
            edge, face = [(214, 170), (466, 510)][c]
            s.wire(f"to_{table}", name, table, points=[(edge, y), (face, y)], narrow={"points": [(slim_x, slim_y + 32), (slim_x, 330)] if below else [(slim_x, 90), (slim_x, 60)]})
        elif name != "order_number":
            facts[name] = 1
still(
    "One row: 2 pens of order 1042. Its keys lead to four small tables that say when, what, who and why.",
    column(s.draw(values=values, filled=facts)),
)
