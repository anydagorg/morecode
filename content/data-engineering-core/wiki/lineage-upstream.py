"""A revenue figure that is too high, followed up one table at a time to a product that is listed twice."""

from datetime import date

from visuals import at, go, scene, step

assert date(2026, 11, 23).strftime("%A") == "Monday" and date(2026, 11, 24).strftime("%A") == "Tuesday"
RIGHT = 40_000 * 25  # a Monday's goods
BLUE, PRICE = 2_000, 8  # sales of blue ink that day, assumed, and what one is
WRONG = RIGHT + BLUE * PRICE  # each of them counted a second time
assert (RIGHT, WRONG) == (1_000_000, 1_016_000)

s = scene(wide=(680, 262), narrow=(340, 450))
s.part("orders", "block", at(84, 52, size=(130, 56), value=(0, 48)), at(84, 54, size=(140, 56), value=(0, 48)), name="orders")
s.part("products", "block", at(84, 190, size=(130, 56), value=(0, 48), badge=(0, -40)), at(256, 54, size=(140, 56), value=(0, 48), badge=(0, -40)), name="products")
s.part("sales", "block", at(272, 120, size=(130, 56), value=(0, 48)), at(170, 180, size=(140, 56), value=(108, 0)), name="sales")
s.part("daily", "block", at(450, 120, size=(140, 56), value=(0, 48)), at(170, 284, size=(140, 56), value=(118, 0)), name="daily_revenue")
s.part("report", "browser", at(616, 120, value=(0, 74)), at(170, 380, value=(100, 0)), name="Report")
s.wire("o", "orders", "sales", points=[(153, 52), (180, 52), (180, 108), (203, 108)], narrow={"points": [(84, 83), (84, 122), (140, 122), (140, 148)]})
s.wire("p", "products", "sales", points=[(153, 190), (180, 190), (180, 132), (203, 132)], narrow={"points": [(256, 83), (256, 122), (200, 122), (200, 148)]})
s.wire("build", "sales", "daily", points=[(341, 120), (376, 120)], narrow={"points": [(170, 212), (170, 252)]})
s.wire("show", "daily", "report", points=[(524, 120), (578, 120)], narrow={"points": [(170, 316), (170, 346)]})


def show(say, **drawn):
    values = drawn.pop("values")
    step(say, s.draw(values=values, **drawn))


seen = {"report": f"€{WRONG:,}"} | {id: "not checked" for id in ["orders", "products", "sales", "daily"]}
show(f"Tuesday 24 November: the report says Monday made **€{WRONG:,}**. The shop says €{RIGHT:,}.", values=dict(seen), bad="report")
seen["daily"] = f"€{WRONG:,}"
show("Go **upstream**. `daily_revenue`, which the report reads, has the same figure.", values=dict(seen), bad=["report", "daily"], now="show", moves=[go("-show", tag="from?")])
seen["sales"] = f"€{WRONG:,}"
show("`sales` is wrong too. Lineage says that it is built from two tables: check **both**.", values=dict(seen), bad=["report", "daily", "sales"], now="build", moves=[go("-build", tag="from?")])
seen["orders"] = f"€{RIGHT:,}"
show("`orders` adds up to what the shop says. Nothing on this side is wrong.", values=dict(seen), bad=["report", "daily", "sales"], done="orders", now="o", moves=[go("-o", tag="from?")])
seen["products"] = "blue ink twice"
show("`products` lists **blue ink twice**, so the join counted each sale of it twice.", values=dict(seen), bad=["report", "daily", "sales", "products", "p"], done="orders", badges={"products": ("cause", "bad")}, moves=[go("-p", tag="from?")])
