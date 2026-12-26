"""A consumer group of three shares three partitions. One consumer dies, and another takes over."""

from visuals import at, go, scene, step

CLICKS, PARTITIONS, TIMEOUT = 100, 3, 45  # a second, and Kafka's default session timeout in seconds
NEW = CLICKS * TIMEOUT // PARTITIONS
SAVED, READ = 812_400, 812_500
assert NEW == 1_500 and READ - SAVED == 100

s = scene(wide=(680, 288), narrow=(340, 388))
Y, SLIM = [44, 142, 240], [52, 176, 300]
for i, name in enumerate("ABC"):
    s.part(f"p{i}", "block", at(140, Y[i], size=(200, 60)), at(80, SLIM[i], size=(148, 60)), name=f"partition {i}")
    s.part(f"c{i}", "server", at(420, Y[i], beside=True, badge=(184, 0)), at(268, SLIM[i], 0.9, badge=(0, 74)), name=f"Counter {name}")
    s.wire(f"r{i}", f"p{i}", f"c{i}", points=[(246, Y[i]), (388, Y[i])], narrow={"points": [(160, SLIM[i]), (238, SLIM[i])]})
s.wire("over", "p2", "c0", points=[(246, Y[2]), (316, Y[2]), (316, Y[0] + 16), (388, Y[0] + 16)], narrow={"points": [(160, SLIM[2]), (200, SLIM[2]), (200, SLIM[0] + 16), (238, SLIM[0] + 16)]})
FINE, OWN = "all read", {f"c{i}": f"partition {i}" for i in range(3)}


def show(say, p2=FINE, on=("r0", "r1", "r2"), badges=OWN, **drawn):
    hidden = [wire for wire in ("r0", "r1", "r2", "over") if wire not in on]
    step(say, s.draw(values={"p0": FINE, "p1": FINE, "p2": p2}, hidden=hidden, badges=badges, filled={"p2": 1}, **drawn))


TWO = OWN | {"c0": "0 and 2"}
show("Three counters form one **consumer group**. Kafka gives each of them one partition.", now=["r0", "r1", "r2"])
show("Counter C crashes. Its clicks go on coming, and nobody reads them.", "nobody reads", ("r0", "r1"), OWN | {"c2": ("crashed", "bad")}, bad="c2")
show("After 45 seconds without a sign of life, the group gives partition 2 to **counter A**.", f"{NEW:,} new clicks", ("r0", "r1", "over"), TWO | {"c2": ("out", "bad")}, now="over", bad="c2")
show("A starts where C last **saved** its offset. C had read 100 clicks more, so they come twice.", f"from {SAVED:,}", ("r0", "r1", "over"), TWO | {"c2": ("out", "bad")}, now="over", bad="c2", moves=[go("over", tag="100 again", ms=1800)])
show("C comes back, and the group shares again. This sharing is called a **rebalance**.", now="r2", badges=OWN | {"c2": ("partition 2", "done")})
