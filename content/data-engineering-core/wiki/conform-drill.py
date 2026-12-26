"""Drilling across: a query for each fact table, then the two answers joined on the country."""

from visuals import at, go, scene, step

SALES = [("Germany", 30), ("Germany", 8), ("Germany", 12), ("France", 8)]
TICKETS = ["Germany", "Germany", "Italy"]
revenue, tickets = {}, {}
for country, money in SALES:
    revenue[country] = revenue.get(country, 0) + money
for country in TICKETS:
    tickets[country] = tickets.get(country, 0) + 1
assert revenue == {"Germany": 50, "France": 8} and tickets == {"Germany": 2, "Italy": 1}

s = scene(wide=(680, 312), narrow=(340, 450))
s.part("sales", "table", at(52, 66), at(44, 32, beside=True), name="sales", note="4 rows")
s.part("tickets", "table", at(52, 236), at(216, 32, beside=True), name="tickets", note="3 rows")
s.part("sde", "block", at(214, 40, size=(148, 56)), at(84, 112, size=(150, 56)), name="Germany")
s.part("sfr", "block", at(214, 104, size=(148, 56)), at(84, 176, size=(150, 56)), name="France")
s.part("tde", "block", at(214, 210, size=(148, 56)), at(256, 112, size=(150, 56)), name="Germany")
s.part("tit", "block", at(214, 274, size=(148, 56)), at(256, 176, size=(150, 56)), name="Italy")
for i, name in enumerate(("Germany", "France", "Italy")):
    s.part(f"m{i}", "block", at(560, 72 + i * 84, size=(190, 60)), at(170, 276 + i * 68, size=(220, 58)), name=name)
s.wire("q1", "sales", "sde", points=[(92, 54), (132, 54)], narrow={"points": [(44, 64), (44, 76)]})
s.wire("q2", "tickets", "tde", points=[(92, 224), (132, 224)], narrow={"points": [(216, 64), (216, 76)]})
s.wire("j1", "sfr", "m0", points=[(296, 40), (380, 40), (380, 72), (458, 72)], narrow={"points": [(84, 212), (84, 239)]})
s.wire("j2", "tde", "m2", points=[(296, 210), (380, 210), (380, 240), (458, 240)], narrow={"points": [(256, 212), (256, 239)]})
ALL = ["q1", "q2", "j1", "j2"]


def show(say, on=(), one=False, two=False, merged=(), **drawn):
    values = {"sde": f"€{revenue['Germany']}" if one else "not asked", "sfr": f"€{revenue['France']}" if one else "not asked"}
    values |= {"tde": f"{tickets['Germany']} tickets" if two else "not asked", "tit": f"{tickets['Italy']} ticket" if two else "not asked"}
    both = {
        "m0": f"€{revenue['Germany']} · {tickets['Germany']} tickets",
        "m1": f"€{revenue['France']} · 0 tickets",
        "m2": f"€0 · {tickets['Italy']} ticket",
    }
    values |= {id: both[id] if id in merged else "not joined" for id in ("m0", "m1", "m2")}
    step(say, s.draw(values=values, now=list(on), hidden=[w for w in ALL if w not in on], **drawn))


show("The report wants revenue **and** tickets by country. Each is in a fact table of its own.")
show("**Query 1** reads only sales, and groups them by the customer's country.", ["q1"], one=True, moves=[go("q1", tag="sales")], filled={"sde": 1, "sfr": 1})
show("**Query 2** reads only tickets, and groups them by the same column.", ["q2"], one=True, two=True, moves=[go("q2", tag="tickets")], filled={"tde": 1, "tit": 1})
show("The two small answers are joined on **country**. Germany is in both.", ["j1", "j2"], one=True, two=True, merged=("m0",), filled={"m0": 1}, moves=[go("j1", tag="€50"), go("j2", tag="2")])
show("A **full outer join** also keeps France, with no tickets, and Italy, with no sales.", one=True, two=True, merged=("m0", "m1", "m2"), filled={"m0": 1, "m1": 1, "m2": 1})
