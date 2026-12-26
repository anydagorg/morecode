"""Order 1042's sales, once through ETL and once through ELT."""

from visuals import at, go, scene, step


s = scene(wide=(680, 320), narrow=(340, 440))
s.part("shop", "database", at(60, 148), at(170, 44, badge=(70, -18)), name="Shop")
s.part("etl", "none", at(200, 18), at(76, 134), name="ETL")
s.part("elt", "none", at(200, 176), at(264, 134), name="ELT")
s.part("server", "server", at(280, 72, value=(0, 74)), at(76, 208, value=(0, 74)), name="Its own server")
s.part("eraw", "table", at(280, 228, value=(0, 64)), at(264, 208, value=(0, 64)), name="Warehouse: raw")
s.part("tsales", "table", at(560, 72, value=(0, 64)), at(76, 354, value=(0, 64)), name="Warehouse: sales")
s.part("esales", "table", at(560, 228, value=(0, 64)), at(264, 354, value=(0, 64)), name="Warehouse: sales")
s.wire("e1", "shop", "server", points=[(60, 108), (60, 72), (244, 72)], narrow={"points": [(130, 44), (76, 44), (76, 120)]})
s.wire("e2", "server", "tsales", points=[(316, 72), (520, 72)], narrow={"points": [(76, 300), (76, 322)]})
s.wire("l1", "shop", "eraw", points=[(60, 210), (60, 228), (240, 228)], narrow={"points": [(210, 44), (264, 44), (264, 120)]})
s.wire("l2", "eraw", "esales", points=[(320, 228), (520, 228)], narrow={"points": [(264, 300), (264, 322)]})
ALL = ["e1", "e2", "l1", "l2"]
NONE = {"server": "idle", "tsales": "empty", "eraw": "empty", "esales": "empty"}


def show(say, on=(), values=NONE, **drawn):
    step(say, s.draw(values=values, hidden=[w for w in ALL if w not in on], **drawn))


show("Ana's order 1042 is in the shop's database. Two pipelines could take it to the warehouse.", badges={"shop": "order 1042"})
show(
    "**ETL** extracts it and **transforms** it on a server of its own: clean, join, price each item.",
    ["e1"], NONE | {"server": "1 order, 3 lines"}, now=["server", "e1"], moves=[go("e1", tag="order")],
)
show(
    "Then it **loads** the result, 3 rows of `sales`. The warehouse never sees the order as it was.",
    ["e1", "e2"], NONE | {"server": "done with it", "tsales": "3 rows"}, now=["e2", "tsales"], moves=[go("e2", tag="3 rows")],
)
show(
    "**ELT** extracts the same order and **loads it as it is** into the warehouse.",
    ["e1", "e2", "l1"], NONE | {"server": "done with it", "tsales": "3 rows", "eraw": "1 order, 3 lines"}, now=["l1", "eraw"], moves=[go("l1", tag="order")],
)
show(
    "Then it **transforms** inside the warehouse, in SQL. Same 3 rows, and the raw ones **stay**.",
    ALL, NONE | {"server": "done with it", "tsales": "3 rows", "eraw": "1 order, 3 lines", "esales": "3 rows"}, now=["l2", "esales"], done=["eraw"], moves=[go("l2", tag="SQL")],
)
