"""Delivery stops counting as revenue: ETL has to go back to the shop, ELT rebuilds from its copy."""

from visuals import at, go, scene, step

GOODS, DELIVERY, ORDERS = 50, 6, 40_000 * 1_000
OLD, NEW = GOODS + DELIVERY, GOODS
assert (OLD, NEW, ORDERS) == (56, 50, 40_000_000)

s = scene(wide=(680, 300), narrow=(340, 438))
s.part("shop", "database", at(60, 150, badge=(72, -26)), at(170, 44, badge=(84, -16)), name="Shop")
s.part("etl", "none", at(330, 18), at(46, 200), name="ETL")
s.part("elt", "none", at(330, 180), at(226, 120), name="ELT")
s.part("eraw", "block", at(330, 222, size=(176, 62)), at(262, 216, size=(146, 66)), name="raw order 1042")
s.part("tsales", "block", at(560, 72, size=(176, 62), badge=(0, 44)), at(78, 362, size=(146, 66), badge=(0, 44)), name="revenue, 1042")
s.part("esales", "block", at(560, 222, size=(176, 62), badge=(0, 44)), at(262, 362, size=(146, 66), badge=(0, 44)), name="revenue, 1042")
s.wire("t1", "shop", "tsales", points=[(60, 110), (60, 72), (464, 72)], narrow={"points": [(130, 44), (78, 44), (78, 320)]})
s.wire("l1", "shop", "eraw", points=[(60, 212), (60, 222), (234, 222)], narrow={"points": [(210, 44), (262, 44), (262, 174)]})
s.wire("l2", "eraw", "esales", points=[(426, 222), (464, 222)], narrow={"points": [(262, 258), (262, 320)]})
ALL = ["t1", "l1", "l2"]


def show(say, t, raw, e, on=ALL, **drawn):
    step(say, s.draw(values={"tsales": t, "eraw": raw, "esales": e}, hidden=[w for w in ALL if w not in on], **drawn))


RAW, WRONG = f"€{GOODS} + €{DELIVERY}", ("old rule", "bad")
show(f"Order 1042 counts as **€{OLD}** of revenue: €{GOODS} of goods and €{DELIVERY} of delivery.", f"€{OLD}", RAW, f"€{OLD}", now=["tsales", "esales"])
show(f"Finance changes the rule: **delivery is not revenue**. Order 1042 should say €{NEW}.", f"€{OLD}", RAW, f"€{OLD}", badges={"tsales": WRONG, "esales": WRONG})
show(
    f"**ELT** kept the raw order. Change the SQL and **rebuild**: the order says €{NEW}. The shop isn't asked.",
    f"€{OLD}", RAW, f"€{NEW}", now=["l2"], filled={"esales": 1}, badges={"tsales": WRONG}, moves=[go("l2", tag="new SQL")],
)
show(
    "**ETL** kept only the total, and €56 can't be split. It has to **read the shop again**: 40M orders.",
    f"€{OLD}", RAW, f"€{NEW}", now=["t1"], filled={"esales": 1}, badges={"shop": "40M orders", "tsales": WRONG}, moves=[go("t1", tag="all again", ms=2000)],
)
show(
    f"Both say €{NEW} now. ETL needed the shop to **still have** every old order as it was.",
    f"€{NEW}", RAW, f"€{NEW}", filled={"tsales": 1, "esales": 1},
)
