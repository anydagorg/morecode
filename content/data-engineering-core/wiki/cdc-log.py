"""An insert, an update and a delete go through the database's log to the warehouse."""

from visuals import at, go, scene, step

s = scene(wide=(680, 262), narrow=(340, 448))
s.part("db", "database", at(52, 126, badge=(4, -48)), at(60, 88, badge=(0, -48)), name="Shop")
LOG = [("501", "insert 2042"), ("502", "update 2042"), ("503", "delete 2041")]
s.part("log", "none", (222, 14), (246, 14), name="The database's log")
for i, (position, _) in enumerate(LOG):
    s.part(f"l{i}", "block", at(222, 62 + i * 68, size=(150, 56)), at(246, 56 + i * 64, size=(150, 54)), name=position)
s.part("reader", "server", at(402, 126, value=(0, 78)), at(170, 274, value=(98, 0)), name="Reader")
s.part("copy", "none", (590, 14), (170, 352), name="Warehouse")
for i, order in enumerate(("2041", "2042")):
    s.part(f"c{order}", "block", at(590, 80 + i * 92, size=(150, 56)), at(86 + i * 168, 398, size=(150, 56)), name=f"order {order}")
for i in range(3):
    y, below = 62 + i * 68, 56 + i * 64
    s.wire(f"w{i}", "db", f"l{i}", points=[(84, 114 + i * 12), (114, 114 + i * 12), (114, y), (143, y)], narrow={"points": [(92, 76 + i * 12), (128, 76 + i * 12), (128, below), (167, below)]})
    s.wire(f"r{i}", f"l{i}", "reader", points=[(301, y), (338, y), (338, 114 + i * 12), (370, 114 + i * 12)], narrow={"points": [(325, below), (334, below), (334, 226), (170, 226), (170, 238)]})
s.wire("p2041", "reader", "c2041", points=[(434, 116), (474, 116), (474, 80), (511, 80)], narrow={"points": [(138, 274), (86, 274), (86, 366)]})
s.wire("p2042", "reader", "c2042", points=[(434, 136), (474, 136), (474, 172), (511, 172)], narrow={"points": [(180, 330), (254, 330), (254, 366)]})
WIRES = {f"{side}{i}" for side in "wr" for i in range(3)} | {"p2041", "p2042"}
written, copy, read = [], {"2041": "placed", "2042": "not there yet"}, 500


def show(say, on, moves=(), **drawn):
    values = {f"l{i}": what if position in written else "not written yet" for i, (position, what) in enumerate(LOG)}
    values |= {f"c{order}": status for order, status in copy.items()} | {"reader": f"read to {read}"}
    step(say, s.draw(values=values, filled={f"l{i}": 1 for i in range(len(written))}, now=on, hidden=sorted(WIRES - set(on)), moves=moves, **drawn))


written.append("501")
show("Order 2042 is placed. The database writes the **insert** in its log, at position 501.", ["w0"], [go("w0", tag="insert")], badges={"db": "2042 placed"})
copy["2042"], read = "placed", 501
show("The **reader** follows the log. It sends the insert on, and the warehouse has the order.", ["r0", "p2042"], [go("r0", "p2042", tag="insert", ms=2200)])
written.append("502")
copy["2042"], read = "shipped", 502
show("The order ships. The **update** takes the same way, a moment later.", ["w1", "r1", "p2042"], [go("w1", "r1", "p2042", tag="update", ms=3000)], badges={"db": "2042 ships"})
written.append("503")
copy["2041"], read = "deleted", 503
show("Order 2041 is deleted. The row is gone, but the log says **delete**.", ["w2", "r2", "p2041"], [go("w2", "r2", "p2041", tag="delete", ms=3000)], badges={"db": "2041 deleted"})
assert written == [position for position, _ in LOG] and copy == {"2041": "deleted", "2042": "shipped"}
show("Three changes, **in order**. The reader asked the shop's tables nothing.", [], badges={"db": ("0 queries", "done")})
