"""Before the shop turns country names into codes: everything that reads the column, followed down."""

from visuals import at, go, scene, step

NAME, CODE, OTHER = "Germany", "DE", "France"
assert NAME != CODE and OTHER != "FR"

s = scene(wide=(680, 310), narrow=(340, 470))
s.part("shop", "block", at(82, 150, size=(140, 58), value=(0, 48)), at(170, 40, size=(190, 54), value=(0, 46)), name="shop.customers")
s.part("dim", "block", at(294, 150, size=(176, 58), value=(0, 48)), at(170, 152, size=(200, 54), value=(0, 46)), name="warehouse.customers")
READERS = [("group", "revenue_by_country"), ("filter", "french_orders"), ("hand", "a query by hand")]
for i, (id, name) in enumerate(READERS):
    s.part(id, "block", at(560, 48 + i * 104, size=(188, 54), value=(0, 46)), at(204, 252 + i * 82, size=(180, 50), value=(0, 40)), name=name)
s.wire("copy", "shop", "dim", points=[(156, 150), (202, 150)], narrow={"points": [(170, 70), (170, 121)]})
s.wire("w0", "dim", "group", points=[(386, 138), (420, 138), (420, 48), (462, 48)], narrow={"points": [(84, 180), (84, 252), (113, 252)]})
s.wire("w1", "dim", "filter", points=[(386, 152), (462, 152)], narrow={"points": [(69, 152), (48, 152), (48, 334), (113, 334)]})
s.wire("w2", "dim", "hand", points=[(386, 166), (420, 166), (420, 256), (462, 256)], narrow={"points": [(271, 152), (320, 152), (320, 416), (295, 416)]})


def show(say, **drawn):
    step(say, s.draw(**drawn))


START = {"shop": "country", "dim": "not checked"} | {id: "not checked" for id, _ in READERS}
ALL = START | {"dim": "country"}
GROUP = {"group": "selects it"}
FILTER = {"filter": "only filters"}
HAND = {"hand": "outside dbt"}
show(f"The shop wants to store `{CODE}` where `country` says `{NAME}`. Who would notice?", values=START, now="shop")
show("Go **downstream**. The warehouse copies the column, so the codes would arrive there too.", values=ALL, now=["dim", "copy"], moves=[go("copy", tag=CODE)])
show("`revenue_by_country` selects it. **Column lineage** shows this: its report would list codes.", values=ALL | GROUP, now="group", moves=[go("w0", tag=CODE)])
show(f"`french_orders` asks for `'{OTHER}'`. It would find **nothing**, and dbt's column graph misses it.", values=ALL | GROUP | FILTER, bad=["filter", "w1"], moves=[go("w1", tag=CODE)])
show("Someone runs a query by hand. It is in no project: look in the warehouse's **query history**.", values=ALL | GROUP | FILTER | HAND, bad=["filter", "w1"], now="hand", moves=[go("w2", tag=CODE)])
show("Three readers to change or to warn **before** the shop changes a single value.", values=ALL | GROUP | FILTER | HAND, now=["group", "filter", "hand"])
