"""Lea looks for cake mix: the shops near enough, their stock, and the sum."""

from visuals import at, go, scene, step

STOCK = {"Mill Lane": 8, "Station": 3, "Airport": 0}
total = sum(STOCK.values())
assert total == 11
SUM = "+".join(map(str, STOCK.values()))

s = scene(wide=(680, 276), narrow=(340, 414))
s.part("lea", "phone", at(60, 126, value=(0, 72)), at(170, 42, value=(84, 0)), name="Lea")
s.part("api", "server", at(290, 126, badge=(0, -54)), at(170, 188, badge=(100, 0)), name="Server")
s.part("near", "block", at(566, 54, size=(170, 62)), at(84, 336, size=(148, 62)), name="Near shops")
s.part("stock", "database", at(530, 190, value=(84, 0)), at(264, 326, value=(0, 72)), name="Stock")
s.wire("ask", "lea", "api")
s.wire("which", "api", "near", shift=-10, bend=400, narrow={"shift": -14, "bend": 272})
s.wire("count", "api", "stock", shift=10, bend=400, narrow={"shift": 14, "bend": 272})

step(
    "Lea looks for cake mix. The app sends **her address** along.",
    s.draw(now="ask", values={"near": "?"}, moves=[go("ask", tag="GET /v1/products", ms=1600)]),
)
step(
    "The server first asks **which shops** can reach her within the hour.",
    s.draw(now="which", values={"near": f"{len(STOCK)} of 3,000"}, moves=[go("which", tag="near Lea?", round=True, ms=2000)]),
)
step(
    "It reads the stock of **those three only**, with one query.",
    s.draw(
        now="count", values={"near": f"{len(STOCK)} of 3,000", "stock": (f"{len(STOCK)} rows", "now")},
        moves=[go("count", tag="cake mix?", round=True, ms=2000)],
    ),
)
step(
    f"It adds up the cake mix: {' + '.join(map(str, STOCK.values()))} = {total}.",
    s.draw(values={"near": f"{len(STOCK)} of 3,000", "stock": f"{len(STOCK)} rows"}, badges={"api": (f"{SUM} = {total}", "done")}),
)
step(
    f"Lea reads \"{total} left\". **It is a sum over the shops near her.**",
    s.draw(
        now="ask", back="ask", values={"near": f"{len(STOCK)} of 3,000", "stock": f"{len(STOCK)} rows", "lea": (f"{total} left", "now")},
        moves=[go("-ask", tag=f"{total} left")],
    ),
)
