"""The heavy key joined by a broadcast, the rest by a sort-merge join, and the two put together."""

from visuals import at, go, scene, step

CLICKS = 100 * 86_400 * 365
heavy = CLICKS * 22 // 100
others = CLICKS - heavy
assert heavy + others == CLICKS and round(heavy / 1e6) == 694 and round(others / 1e9, 1) == 2.5
assert round(others * 500 / 200 / 1e9, 2) == 6.15  # the shuffled tasks of the rest

s = scene(wide=(680, 256), narrow=(340, 470))
s.part("all", "block", at(76, 128, size=(130, 66)), at(170, 40, size=(220, 60)), name="clicks")
s.part("h", "block", at(276, 66, size=(180, 74)), at(84, 164, size=(148, 74)), name="reseller's")
s.part("o", "block", at(276, 190, size=(180, 74)), at(256, 164, size=(148, 74)), name="all others")
s.part("bc", "block", at(472, 66, size=(140, 74)), at(84, 292, size=(148, 74)), name="broadcast")
s.part("smj", "block", at(472, 190, size=(140, 74)), at(256, 292, size=(148, 74)), name="sort-merge")
s.part("u", "block", at(612, 128, size=(110, 66)), at(170, 424, size=(220, 60)), name="UNION ALL")
s.wire("sh", "all", "h", points=[(149, 118), (167, 118), (167, 66), (178, 66)], narrow={"points": [(84, 78), (84, 119)]})
s.wire("so", "all", "o", points=[(149, 140), (167, 140), (167, 190), (178, 190)], narrow={"points": [(256, 78), (256, 119)]})
s.wire("hb", "h", "bc", points=[(374, 66), (394, 66)], narrow={"points": [(84, 209), (84, 247)]})
s.wire("os", "o", "smj", points=[(374, 190), (394, 190)], narrow={"points": [(256, 209), (256, 247)]})
s.wire("bu", "bc", "u", points=[(550, 66), (612, 66), (612, 87)], narrow={"points": [(84, 337), (84, 386)]})
s.wire("su", "smj", "u", points=[(550, 190), (612, 190), (612, 169)], narrow={"points": [(256, 337), (256, 386)]})
WIRES = {"sh", "so", "hb", "os", "bu", "su"}


def show(say, h, o, bc, smj, u, on=(), **drawn):
    values = {"all": "3.2 billion", "h": h, "o": o, "bc": bc, "smj": smj, "u": u}
    step(say, s.draw(values=values, hidden=sorted(WIRES - set(on)), now=list(on), **drawn))


show("Find the heavy key with a count by customer, then **cut the clicks in two**.", "694 million", "2.5 billion", "not run", "not run", "nothing", ["sh", "so"], moves=[go("sh"), go("so")])
show("The reseller's **one profile row**, 2 KB, is broadcast to every machine.", "694 million", "2.5 billion", "1 row, 2 KB", "not run", "nothing", ["hb"], moves=[go("hb", tag="2 KB")])
show("Its clicks are joined **where they are read**. No shuffle, so no task gets them all.", "not moved", "2.5 billion", "joined", "not run", "nothing", filled={"bc": 1})
show("The others are shuffled and joined as before: about **6 GB a task**, none heavy.", "not moved", "shuffled", "joined", "6 GB a task", "nothing", ["os"], filled={"bc": 1}, moves=[go("os")])
show("`UNION ALL` puts the two results together: **every click once**, as before.", "not moved", "shuffled", "joined", "joined", "3.2 billion", ["bu", "su"], filled={"u": 1}, moves=[go("bu"), go("su")])
