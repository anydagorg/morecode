"""The map of the subject: one sale goes from the shop to a chart, past everything between them."""

from visuals import at, go, scene, step

s = scene(wide=(680, 290), narrow=(340, 478))
s.part("shop", "database", at(60, 48, badge=(84, -26)), at(56, 46, badge=(6, -35)), name="Orders")
s.part("site", "browser", at(60, 146, 0.9), at(170, 46, 0.9), name="Clicks")
s.part("post", "file", at(60, 240, 0.9), at(284, 46, 0.9), name="Deliveries")
s.part("pipe", "queue", at(254, 146, 1.1, badge=(0, -40)), at(170, 172, 1.1, badge=(106, 0)), name="Pipelines")
s.part("store", "table", at(424, 146, 1.1, badge=(0, -46)), at(170, 292, 1.1, badge=(100, 0)), name="Warehouse")
s.part("chart", "browser", at(610, 82, badge=(0, -44)), at(86, 418, badge=(62, -30)), name="Dashboard")
s.part("people", "person", (610, 208), (262, 418), name="Analyst")
for i, id in enumerate(("shop", "site", "post")):
    y = [48, 146, 240][i]
    x = [56, 170, 284][i]
    s.wire(
        f"in{i}", id, "pipe", points=[(104, y), (160, y), (160, 134 + i * 12), (206, 134 + i * 12)] if i != 1 else [(104, 146), (206, 146)],
        narrow={"points": [(x, 106), (x, 124), (156 + i * 14, 124), (156 + i * 14, 146)] if i != 1 else [(170, 106), (170, 146)]},
    )
s.wire("load", "pipe", "store", narrow={"points": [(170, 234), (170, 258)]})
s.wire("draw", "store", "chart", points=[(468, 136), (520, 136), (520, 82), (568, 82)], narrow={"points": [(150, 356), (150, 370), (86, 370), (86, 386)]})
s.wire("ask", "store", "people", points=[(468, 156), (520, 156), (520, 208), (584, 208)], narrow={"points": [(190, 356), (190, 370), (262, 370), (262, 382)]})

step("Someone buys a pen. The **shop's database** gets one new order.", s.draw(now="shop", badges={"shop": "1 new order"}))
step(
    "**Pipelines** copy it out, with the clicks on the site and the courier's files.",
    s.draw(now=["in0", "in1", "in2"], badges={"pipe": "every night"}, moves=[go("in0", tag="order"), go("in1"), go("in2")]),
)
step(
    "The **warehouse** keeps all of it for years, in tables made for questions.",
    s.draw(now=["load", "store"], badges={"store": "1,000 days"}, moves=[go("load", tag="sales")]),
)
step(
    "People and dashboards ask it, and the shop's database is **left alone**.",
    s.draw(now=["draw", "ask"], badges={"chart": ("+1 pen", "done")}, moves=[go("draw"), go("ask")]),
)
