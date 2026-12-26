"""A reader saves the day's total and its offset in one database transaction, so a crash leaves
both or neither."""

from visuals import at, go, scene, step

SALES = {"6001": 30, "6002": 12, "6003": 45}  # goods, in euros, at offsets 20, 21 and 22
FIRST = 20
TOTALS = [sum(list(SALES.values())[: i + 1]) for i in range(len(SALES))]
assert TOTALS == [30, 42, 87]

s = scene(wide=(680, 306), narrow=(340, 390))
s.part("orders", "none", at(338, 14), at(170, 14), name="topic orders")
for i, (order, goods) in enumerate(SALES.items()):
    s.part(f"o{i}", "block", at(188 + i * 150, 62, size=(136, 56)), at(60 + i * 110, 60, size=(104, 56)), name=f"offset {FIRST + i}")
s.part("reader", "server", at(338, 156, 0.9, beside=True, badge=(-84, -22)), at(170, 156, 0.9, beside=True, badge=(-84, -22)), name="Reader")
s.part("total", "block", at(250, 248, size=(160, 56)), at(90, 260, size=(150, 56)), name="day's total")
s.part("offset", "block", at(426, 248, size=(160, 56)), at(250, 260, size=(150, 56)), name="next offset")
s.part("db", "database", at(590, 236, badge=(0, -46)), at(166, 340, beside=True, badge=(-92, 0)), name="Database")
for i in range(3):
    x, y = 188 + i * 150, 60 + i * 110
    s.wire(f"read{i}", f"o{i}", "reader", points=[(x, 98), (x, 114), (338, 114), (338, 123)], narrow={"points": [(y, 96), (y, 110), (170, 110), (170, 123)]})
s.wire("commit", "reader", "total", points=[(322, 188), (322, 200), (250, 200), (250, 212)], narrow={"points": [(152, 188), (152, 204), (90, 204), (90, 224)]})
s.wire("commit2", "reader", "offset", points=[(354, 188), (354, 200), (426, 200), (426, 212)], narrow={"points": [(188, 188), (188, 204), (250, 204), (250, 224)]})
s.wire("ask", "offset", "reader", points=[(510, 248), (530, 248), (530, 156), (440, 156)], narrow={"points": [(328, 260), (334, 260), (334, 156), (262, 156)]})
WIRES = {"read0", "read1", "read2", "commit", "commit2", "ask"}
BOTH = ["commit", "commit2"]


def show(say, total, offset, on=(), bad=(), pending=False, **drawn):
    values = {f"o{i}": f"{order}: €{goods}" for i, (order, goods) in enumerate(SALES.items())}
    values |= {"total": f"€{total}" + ("?" if pending else ""), "offset": str(offset) + ("?" if pending else "")}
    filled = {f"o{i}": 1 for i in range(3)} | {"total": 1, "offset": 1}
    step(
        say,
        s.draw(values=values, filled=filled, now=list(on), open=["total", "offset"] if pending else None, hidden=sorted(WIRES - set(on) - set(bad)), bad=list(bad), **drawn),
    )


show("A reader adds up the goods of each order. The database holds the total **and** the next offset.", TOTALS[0], 21)
show("For order 6002 one **transaction** changes both: €42 and 22. Neither is final yet.", TOTALS[1], 22, ["read1"] + BOTH, pending=True, moves=[go("read1", tag="6002", ms=1100)], badges={"db": "not committed"})
show("It **crashes** before the commit. The database rolls both back: €30 and 21.", TOTALS[0], 21, bad=["reader"], badges={"reader": ("crashed", "bad"), "db": ("rolled back", "bad")})
show("A new start asks the database where it was: 21. It reads 6002 again.", TOTALS[0], 21, ["ask", "read1"], moves=[go("ask", tag="21", ms=1100), go("read1", tag="6002", ms=1100)])
show("This time the commit is made: **€42 and 22**, together.", TOTALS[1], 22, BOTH, moves=[go("commit", tag="€42", ms=1400), go("commit2", tag="22", ms=1400)], badges={"db": ("committed", "done")})
assert TOTALS[2] == 30 + 12 + 45
show("Then 6003: **€87** and 23. A crash at any point leaves each order in the total once, or not yet.", TOTALS[2], 23, ["read2"] + BOTH, moves=[go("read2", tag="6003", ms=1100)], badges={"db": ("committed", "done")})
