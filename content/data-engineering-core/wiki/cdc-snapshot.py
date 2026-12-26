"""The first copy of a table, then the log from the position where that copy was taken."""

from visuals import at, go, scene, step

START, CHANGE = 400, 401
assert CHANGE > START
s = scene(wide=(680, 276), narrow=(340, 330))
s.part("shop", "none", (104, 14), (74, 14), name="Shop")
s.part("wh", "none", (576, 14), (266, 14), name="Warehouse")
s.part("row", "block", at(104, 56, size=(176, 56)), at(74, 54, size=(136, 54)), name="order 2010")
s.part("copy", "block", at(576, 56, size=(176, 56), badge=(0, 42)), at(266, 54, size=(136, 54), badge=(0, 40)), name="order 2010")
s.part("reader", "server", at(340, 120, value=(0, 72), badge=(0, -50)), at(170, 164, value=(0, 74), badge=(-64, 38)), name="Reader")
LOG = [("l0", "log up to 397"), ("l1", "log 398 to 400"), ("l2", "log 401")]
for i, (id, name) in enumerate(LOG):
    s.part(id, "block", at(104 + i * 236, 244, size=(176, 56)), at([56, 170, 284][i], 298, size=(110, 54)), name=name if i != 1 else "398 to 400")
s.wire("read", "row", "reader", points=[(104, 90), (104, 120), (306, 120)], narrow={"points": [(74, 87), (74, 158), (138, 158)]})
s.wire("put", "reader", "copy", points=[(372, 100), (440, 100), (440, 56), (482, 56)], narrow={"points": [(168, 128), (168, 54), (195, 54)]})
s.wire("follow", "l2", "reader", points=[(576, 210), (576, 136), (374, 136)], narrow={"points": [(284, 265), (284, 164), (204, 164)]})
WIRES = {"read", "put", "follow"}


def show(say, row, copy, note, change=False, on=(), **drawn):
    values = {"row": row, "copy": copy, "l0": "deleted", "l1": "kept", "l2": "2010 ships" if change else "not yet"}
    if note:
        values["reader"] = note
    step(say, s.draw(values=values, filled={"l1": 1} | ({"l2": 1} if change else {}), now=list(on), hidden=sorted(WIRES - set(on)), **drawn))


place = f"from {START}"
show("The log goes back a few days. It has **nothing on most** of the 40 million orders.", "placed", "not copied yet", None)
show(f"So the reader first writes down where the log is now: **position {START}**.", "placed", "not copied yet", place, badges={"reader": "noted"})
show(
    "Then it copies the whole table, **as it was at 400**. This is the snapshot.",
    "placed", "placed", place, on=["read", "put"], moves=[go("read", "put", tag="40M orders", ms=2600)],
)
show("While it copies, order 2010 ships: change 401. The copy says `placed`.", "shipped", "placed", place, change=True, badges={"copy": ("behind", "bad")})
show(
    "The copy is done. The reader goes on **from 400**, so change 401 comes next.",
    "shipped", "shipped", "read to 401", change=True, on=["follow", "put"], moves=[go("follow", "put", tag="update 2010", ms=2600)], badges={"copy": ("right", "done")},
)
