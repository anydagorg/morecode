"""An old change comes a second time, after a newer one. The position says that it is old."""

from visuals import at, go, scene, step

OLD, NEW = (924, "placed, €30"), (927, "shipped, €30")
assert OLD[0] < NEW[0]

s = scene(wide=(680, 206), narrow=(340, 342))
s.part("topic", "none", at(116, 16), at(86, 16), name="the topic, order 9005")
s.part("c924", "block", at(116, 66, size=(200, 56)), at(86, 64, size=(156, 56)), name="change 924")
s.part("c927", "block", at(116, 142, size=(200, 56)), at(254, 64, size=(156, 56)), name="change 927")
s.part("loader", "server", at(344, 104, badge=(0, -50)), at(170, 166, badge=(74, 0)), name="Loader")
s.part("row", "block", at(566, 104, size=(200, 72), badge=(0, 58)), at(170, 276, size=(210, 66), badge=(0, 48)), name="orders_now")
s.wire("one", "c924", "loader", points=[(217, 66), (270, 66), (270, 94), (308, 94)], narrow={"points": [(86, 93), (86, 158), (136, 158)]})
s.wire("two", "c927", "loader", points=[(217, 142), (270, 142), (270, 114), (308, 114)], narrow={"points": [(254, 93), (254, 128), (170, 128), (170, 132)]})
s.wire("write", "loader", "row", narrow={"points": [(170, 224), (170, 242)]})
WIRES = {"one", "two", "write"}


def show(say, row, on=(), **drawn):
    step(say, s.draw(values={"c924": OLD[1], "c927": NEW[1], "row": row}, hidden=sorted(WIRES - set(on)), **drawn))


show("The loader reads both changes and writes the last one: **shipped, at 927**.", "shipped, 927", on=["one", "two", "write"], now=["two", "write"], moves=[go("two", "write", tag="927", ms=2400)])
show("Then it **crashes** before it has saved its place in the topic. So a new one starts further back.", "shipped, 927", bad="loader", badges={"loader": ("crash", "bad")})
show("It reads again, and this batch **ends after 924**. What it holds is older than the row.", "shipped, 927", on=["one"], now="one", moves=[go("one", tag="924")], badges={"loader": "924"})
show("Written without a look, 924 would put the order **back to placed** until 927 comes again.", "placed, 924", on=["write"], bad=["write", "row"], moves=[go("write", tag="924")], badges={"row": ("wrong", "bad")})
show("So the merge **compares positions**: 924 is below 927, and the row stays as it is.", "shipped, 927", badges={"loader": "924 < 927", "row": ("kept", "done")}, done="row")
