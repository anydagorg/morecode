"""The same crash, with a packing list that holds one line for each order number: the second time changes nothing."""

from visuals import at, go, scene, step

ORDERS = ["6001", "6002", "6003"]  # at offsets 20, 21 and 22 of the topic `orders`
FIRST = 20

s = scene(wide=(680, 290), narrow=(340, 410))
s.part("orders", "none", at(338, 14), at(170, 14), name="topic orders")
for i, order in enumerate(ORDERS):
    s.part(f"o{i}", "block", at(188 + i * 150, 62, size=(136, 56)), at(60 + i * 110, 60, size=(104, 56)), name=f"offset {FIRST + i}")
s.part("reader", "server", at(338, 156, 0.9, beside=True, badge=(-84, -22)), at(170, 156, 0.9, beside=True, badge=(-84, -22)), name="Reader")
s.part("saved", "block", at(122, 242, size=(170, 56)), at(170, 244, size=(170, 56)), name="saved offset")
s.part("list", "none", at(478, 204, badge=(-128, 0)), at(170, 314, badge=(0, -22)), name="packing list")
for i in range(4):
    s.part(f"l{i}", "block", at(348 + i * 88, 248, size=(80, 52)), at(44 + i * 84, 360, size=(78, 52)), name=f"line {i + 1}")
for i in range(3):
    x, y = 188 + i * 150, 60 + i * 110
    s.wire(f"read{i}", f"o{i}", "reader", points=[(x, 98), (x, 114), (338, 114), (338, 123)], narrow={"points": [(y, 96), (y, 110), (170, 110), (170, 123)]})
s.wire("save", "reader", "saved", points=[(306, 156), (122, 156), (122, 210)], narrow={"points": [(152, 188), (152, 212)]})
s.wire("write", "reader", "list", points=[(440, 156), (478, 156), (478, 188)], narrow={"points": [(188, 188), (188, 200), (300, 200), (300, 314), (230, 314)]})
WIRES = {"read0", "read1", "read2", "save", "write"}


def show(say, saved, lines, on=(), bad=(), **drawn):
    values = {f"o{i}": f"order {order}" for i, order in enumerate(ORDERS)}
    values |= {"saved": str(saved)} | {f"l{i}": lines[i] if i < len(lines) else "empty" for i in range(4)}
    filled = {f"o{i}": 1 for i in range(3)} | {f"l{i}": 1 for i in range(len(lines))}
    step(say, s.draw(values=values, filled=filled, now=list(on), hidden=sorted(WIRES - set(on) - set(bad)), bad=list(bad), **drawn))


lines = ["6001", "6002"]
show("The same crash: 6002 is on the list, and the saved offset still says 21.", 21, lines, badges={"reader": ("crashed", "bad")}, bad=["reader"])
show("This list has **one line for each order number**. A new start reads 6002 again.", 21, lines, ["read1"], moves=[go("read1", tag="6002", ms=1100)])
assert lines.count("6002") == 1
show("It asks for a line only if 6002 has none. It has one, so **nothing changes**.", 22, lines, ["write", "save"], moves=[go("write", tag="6002?", ms=1600), go("save", tag="22", ms=1600)], badges={"list": ("6002 is there", "done")})
lines = lines + ["6003"]
assert lines == ORDERS
show("Then 6003. Three orders, three lines: 6002 was read twice and **listed once**.", 23, lines, ["read2", "write", "save"], moves=[go("read2", tag="6003", ms=1100), go("write", tag="6003", ms=1600)])
