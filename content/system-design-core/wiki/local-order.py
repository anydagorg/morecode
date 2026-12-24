"""Lea's order: three counts go down and one order is written, all in one transaction."""

from visuals import at, go, scene, step

STOCK = {"Candles": 1, "Cake mix": 8, "Lemonade": 12}
BASKET = {"Candles": 1, "Cake mix": 1, "Lemonade": 2}
left = {name: STOCK[name] - BASKET[name] for name in STOCK}
assert list(left.values()) == [0, 7, 10]

s = scene(wide=(680, 330), narrow=(340, 444))
s.part("lea", "phone", at(56, 150, badge=(0, -50)), at(60, 74, badge=(0, -50)), name="Lea")
s.part("api", "server", at(236, 150, badge=(0, -54)), at(248, 74, badge=(0, -50)), name="Server")
s.part("title", "none", at(519, 22), at(170, 192), name="One database")
ids = {}
for i, name in enumerate(STOCK):
    ids[name] = f"item{i}"
    s.part(f"item{i}", "block", at(444, 82 + i * 82, size=(130, 58)), at(94, 236 + i * 76, size=(124, 58)), name=name)
s.part("orders", "block", at(604, 164, size=(118, 58)), at(248, 312, size=(124, 58)), name="Orders")
s.wire("ask", "lea", "api", narrow={})
s.wire("frame", "orders", "orders", plain=True, points=[(364, 42), (674, 42), (674, 290), (364, 290), (364, 42)],
       narrow={"points": [(16, 168), (326, 168), (326, 432), (16, 432), (16, 168)]})
s.wire("work", "api", "orders", points=[(270, 150), (356, 150)], narrow={"points": [(248, 132), (248, 160)]})


def counts(of, mark=None):
    return {ids[name]: (str(n), mark) if mark else str(n) for name, n in of.items()}


start = {ids[name]: f"{n} left" for name, n in STOCK.items()}
end = {ids[name]: f"{STOCK[name]} → {n}" for name, n in left.items()}
now = {ids[name]: f"{n} left" for name, n in left.items()}
step(
    "Lea orders candles, a cake mix and two lemonades.",
    s.draw(now="ask", values=start | {"orders": "none yet"}, moves=[go("ask", tag="POST /v1/orders", ms=1600)]),
)
step(
    "Mill Lane is the closest shop with all three. A **transaction** starts there.",
    s.draw(now="work", open="frame", values=start | {"orders": "none yet"}, badges={"api": "begin"}, moves=[go("work", tag="begin")]),
)
step(
    "It takes each item off the count, **only if enough is left**.",
    s.draw(now="work", open="frame", filled={id: 1 for id in ids.values()}, values=end | {"orders": "none yet"}, moves=[go("work", tag="take 3 items")]),
)
step(
    "It writes the order too. **Nobody else sees any of this yet.**",
    s.draw(now="work", open="frame", filled={"orders": 1}, values=end | {"orders": "Lea's basket"}, moves=[go("work", tag="write the order", ms=1400)]),
)
step(
    "Commit: **all four changes** become real in the same moment.",
    s.draw(now="frame", values=now | {"orders": "Lea's basket"}, badges={"api": ("commit", "done")}, moves=[go("work", tag="commit")]),
)
step(
    "Only now does Lea get her yes. **An order takes everything, or nothing.**",
    s.draw(now="ask", back="ask", values=now | {"orders": "Lea's basket"}, badges={"lea": ("by 20:10", "done")}, moves=[go("-ask", tag="201 Created")]),
)
