"""One order for two classes: a plain join gives it once for each, and its amount twice."""

from visuals import at, go, scene, step

ORDER, AMOUNT = "8003", 120
CLASSES = ["4A", "4B"]
joined = [(ORDER, name, AMOUNT) for name in CLASSES]
assert len(joined) == 2 and sum(amount for *_, amount in joined) == 240 == 2 * AMOUNT

s = scene(wide=(680, 236), narrow=(340, 424))
s.part("sale", "block", at(100, 118, size=(152, 60)), at(170, 40, size=(180, 60)), name="order 8003")
s.part("b0", "block", at(300, 58, size=(128, 60)), at(84, 150, size=(152, 60)), name="for class")
s.part("b1", "block", at(300, 178, size=(128, 60)), at(256, 150, size=(152, 60)), name="for class")
s.part("r0", "block", at(470, 58, size=(128, 60)), at(84, 264, size=(152, 60)), name="joined row")
s.part("r1", "block", at(470, 178, size=(128, 60)), at(256, 264, size=(152, 60)), name="joined row")
s.part("sum", "block", at(610, 118, size=(120, 60), badge=(0, -44)), at(170, 364, size=(180, 60), badge=(0, 44)), name="SUM(revenue)")
s.wire("w0", "sale", "b0", points=[(184, 104), (208, 104), (208, 58), (228, 58)], narrow={"points": [(120, 78), (120, 96), (84, 96), (84, 112)]})
s.wire("w1", "sale", "b1", points=[(184, 132), (208, 132), (208, 178), (228, 178)], narrow={"points": [(220, 78), (220, 96), (256, 96), (256, 112)]})
s.wire("j0", "b0", "r0", points=[(372, 58), (398, 58)], narrow={"points": [(84, 188), (84, 226)]})
s.wire("j1", "b1", "r1", points=[(372, 178), (398, 178)], narrow={"points": [(256, 188), (256, 226)]})
ALL = ["w0", "w1", "j0", "j1"]


def show(say, on=(), sharing=False, joined_=False, total=None, **drawn):
    values = {"sale": f"€{AMOUNT}", "sum": total or "not yet"}
    values |= {f"b{i}": name if sharing else "not asked" for i, name in enumerate(CLASSES)}
    values |= {f"r{i}": f"€{AMOUNT}" if joined_ else "no row yet" for i in range(2)}
    step(say, s.draw(values=values, hidden=[w for w in ALL if w not in on], now=list(on), **drawn))


show("A school orders €120 of notebooks for two classes. In `sales` it is **one row**.", filled={"sale": 1})
show("Which classes? Another table has a row for each of them: **4A** and **4B**.", ["w0", "w1"], True, filled={"b0": 1, "b1": 1})
show("A plain join to it gives the sale **once for each class**: two rows of €120.", ["j0", "j1"], True, True, moves=[go("j0", tag="€120"), go("j1", tag="€120")], filled={"r0": 1, "r1": 1})
show("`SUM(revenue)` says **€240**. Quillby took €120.", sharing=True, joined_=True, total="€240", badges={"sum": ("twice", "bad")}, filled={"r0": 1, "r1": 1})
