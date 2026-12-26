"""Ben's click happens at 12:03 in a tunnel and arrives at 12:11. Cleo's, of 12:06, is there first."""

from visuals import at, scene, step

BEN, CLEO, BACK = 3, 6, 11  # minutes after 12:00
assert BACK - BEN == 8 and CLEO < BACK


def x(minute):
    return 130 + minute * 45


def slim(minute):
    return 74 + minute * 21


s = scene(wide=(680, 262), narrow=(340, 262))
for minute in (BEN, CLEO, BACK):
    s.part(f"t{minute}", "none", (x(minute), 14), (slim(minute), 14), name=f"12:{minute:02}")
s.part("phones", "phone", at(48, 72, 0.8), at(30, 72, 0.8), name="Phones")
s.part("log", "queue", at(48, 206, 0.8), at(32, 206, 0.8), name="Log")
for id, who, happened, arrived in (("b", "Ben", BEN, BACK), ("c", "Cleo", CLEO, CLEO)):
    s.part(f"{id}1", "block", at(x(happened), 70, size=(104, 58), badge=(0, -40) if id == "b" else (0, 40)), at(slim(happened), 70, size=(60, 58), badge=(0, 40)), name=who)
    s.part(f"{id}2", "block", at(x(arrived), 204, size=(104, 58), badge=(0, 42)), at(slim(arrived), 204, size=(60, 58), badge=(0, 42)), name=who)
s.wire("late", "b1", "b2", points=[(x(BEN) + 20, 105), (x(BACK) - 30, 169)], narrow={"points": [(slim(BEN) + 14, 105), (slim(BACK) - 14, 169)]})
s.wire("quick", "c1", "c2", points=[(x(CLEO), 105), (x(CLEO), 169)], narrow={"points": [(slim(CLEO), 105), (slim(CLEO), 169)]})
seen = {"b1": "not yet", "b2": "not yet", "c1": "not yet", "c2": "not yet"}


def show(say, on=(), **drawn):
    full = {id: 1 for id, value in seen.items() if value in ("pen", "ink")}
    hidden = [w for w, id in (("late", "b2"), ("quick", "c2")) if id not in full]
    step(say, s.draw(values=seen, filled=full, hidden=hidden, now=list(on), **drawn))


seen["b1"] = "pen"
show("12:03. Ben opens the pen's page in a tunnel. With no network, his phone **keeps the click**.", ["t3"])
seen["c1"] = seen["c2"] = "ink"
show("12:06. Cleo opens the ink's page at home. Her click is in the log a moment later.", ["quick", "t6"])
seen["b2"] = "pen"
show("12:11. Ben's train leaves the tunnel, and his click arrives, **8 minutes late**.", ["late", "t11"])
show("One click has two times: its **event time** is 12:03, and its **arrival time** 12:11.", ["late", "t3", "t11"])
show("In the log Cleo's click comes first. The order of arrival is **not the order of events**.", ["late", "quick"])
