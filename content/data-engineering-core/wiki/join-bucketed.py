"""Both tables stored in buckets of the customer: each task reads its two buckets, and nothing moves."""

from visuals import at, go, scene, step

BUCKETS = 3  # drawn; the clicks would have many more
CLICKS = ["Ana, Dan", "Ben", "Cleo"]
assert len(CLICKS) == BUCKETS

s = scene(wide=(680, 270), narrow=(340, 330))
s.part("lh", "none", (100, 16), (52, 16), name="clicks")
s.part("th", "none", (340, 16), (170, 16), name="join")
s.part("rh", "none", (580, 16), (288, 16), name="customers")
Y, SLIM = [66, 146, 226], [76, 162, 248]
for i in range(BUCKETS):
    s.part(f"c{i}", "block", at(100, Y[i], size=(170, 58)), at(52, SLIM[i], size=(98, 62)), name=f"bucket {i + 1}")
    s.part(f"t{i}", "block", at(340, Y[i], size=(150, 58)), at(170, SLIM[i], size=(92, 62)), name=f"task {i + 1}")
    s.part(f"p{i}", "block", at(580, Y[i], size=(170, 58)), at(288, SLIM[i], size=(98, 62)), name=f"bucket {i + 1}")
    s.wire(f"a{i}", f"c{i}", f"t{i}", points=[(193, Y[i]), (257, Y[i])], narrow={"points": [(105, SLIM[i]), (116, SLIM[i])]})
    s.wire(f"b{i}", f"p{i}", f"t{i}", points=[(487, Y[i]), (423, Y[i])], narrow={"points": [(235, SLIM[i]), (224, SLIM[i])]})
WIRES = {f"{side}{i}" for side in "ab" for i in range(BUCKETS)}
ALL = sorted(WIRES)


def show(say, clicks, tasks, customers, on=(), **drawn):
    values = {f"c{i}": x for i, x in enumerate(clicks)} | {f"t{i}": x for i, x in enumerate(tasks)} | {f"p{i}": x for i, x in enumerate(customers)}
    full = {f"c{i}": 1 for i, x in enumerate(clicks) if x != "empty"} | {f"p{i}": 1 for i, x in enumerate(customers) if x != "empty"}
    step(say, s.draw(values=values, hidden=sorted(WIRES - set(on)), now=list(on), filled=full, **drawn))


EMPTY, IDLE = ["empty"] * BUCKETS, ["waits"] * BUCKETS
show("Both tables are about to be written **once**, in buckets by customer.", EMPTY, IDLE, EMPTY)
show("A hash of the customer picks the bucket, and **both use 3**. So Ana is in bucket 1 on both sides.", CLICKS, IDLE, CLICKS, done=["c0", "p0"])
show("For the join, task 1 reads bucket 1 of each side. **Nothing is shuffled.**", CLICKS, ["bucket 1", "bucket 2", "bucket 3"], CLICKS, ALL, moves=[go(w, ms=1600) for w in ALL])
show("Tomorrow's join by customer does the same. The work was paid at the write.", CLICKS, ["done"] * 3, CLICKS, done=["t0", "t1", "t2"])
