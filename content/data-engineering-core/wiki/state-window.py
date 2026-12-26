"""Did a product view lead to the basket within ten minutes? Each side waits for the other."""

from visuals import at, go, scene, step

WINDOW = 10  # minutes
VIEW = {"Ben": 2, "Cleo": 4}  # minutes after 14:00
ADD = {"Ben": 7, "Cleo": 20}
A_SECOND = 100
assert ADD["Ben"] - VIEW["Ben"] == 5 <= WINDOW and ADD["Cleo"] - VIEW["Cleo"] == 16 > WINDOW
assert A_SECOND * WINDOW * 60 == 60_000
BEHIND = 3  # minutes, the watermark of the lesson before
assert A_SECOND * (WINDOW + BEHIND) * 60 == 78_000
ITEM = {"Ben": "pen", "Cleo": "ink"}

s = scene(wide=(680, 280), narrow=(340, 456))
s.part("views", "queue", at(62, 76), at(80, 28), name="views")
s.part("adds", "queue", at(62, 200), at(260, 28), name="basket adds")
s.part("kept", "none", at(310, 16), at(170, 124), name="views kept")
s.part("res", "none", at(570, 16), at(170, 300), name="results")
for i, who in enumerate(VIEW):
    s.part(f"v{i}", "block", at(310, 76 + i * 124, size=(176, 60)), at(90 + i * 160, 176, size=(146, 60)), name=f"{who}: {ITEM[who]}")
    s.part(f"r{i}", "block", at(570, 76 + i * 124, size=(180, 60)), at(90 + i * 160, 364, size=(146, 60)), name=f"{who}: {ITEM[who]}")
s.part("clock", "clock", at(438, 124, 0.8, value=(0, 34)), at(120, 434, 0.8, value=(76, 0)))
s.wire("view0", "views", "v0", points=[(108, 76), (214, 76)], narrow={"points": [(80, 90), (80, 142)]})
s.wire("view1", "views", "v1", points=[(108, 76), (160, 76), (160, 200), (214, 200)], narrow={"points": [(100, 90), (100, 98), (244, 98), (244, 142)]})
s.wire("add0", "adds", "v0", points=[(108, 200), (180, 200), (180, 92), (214, 92)], narrow={"points": [(250, 90), (250, 108), (108, 108), (108, 142)]})
s.wire("add1", "adds", "v1", points=[(108, 208), (214, 208)], narrow={"points": [(272, 90), (272, 142)]})
s.wire("out0", "v0", "r0", points=[(402, 76), (474, 76)], narrow={"points": [(70, 210), (70, 328)]})
s.wire("out1", "v1", "r1", points=[(402, 200), (474, 200)], narrow={"points": [(250, 210), (250, 328)]})
WIRES = {f"{kind}{i}" for kind in ("view", "add", "out") for i in range(2)}


def show(say, time, held, results, on=(), **drawn):
    values = {"clock": time}
    values |= {f"v{i}": held.get(i, "not kept") for i in range(2)}
    values |= {f"r{i}": results.get(i, "none yet") for i in range(2)}
    filled = {f"v{i}": 1 for i in held} | {f"r{i}": 1 for i in results}
    step(say, s.draw(values=values, filled=filled, now=list(on), hidden=sorted(WIRES - set(on)), **drawn))


show("A view at 14:02: did Ben add the pen within **10 minutes**? The job keeps the view.", "14:02", {0: "viewed 14:02"}, {}, ["view0"], moves=[go("view0", tag="Ben 14:02", ms=1200)])
show("Cleo views the ink at 14:04. That view waits too.", "14:04", {0: "viewed 14:02", 1: "viewed 14:04"}, {}, ["view1"], moves=[go("view1", tag="Cleo 14:04", ms=1400)])
both = {0: "viewed 14:02", 1: "viewed 14:04"}
show("At 14:07 Ben adds the pen: same customer, same product, 5 minutes later. **A match.**", "14:07", both, {0: "added"}, ["add0", "out0"], moves=[go("add0", "out0", tag="Ben 14:07", ms=2000)])
show("The watermark, the job's event time, passes 14:14. Neither view can match now: **both are dropped**.", "14:15", {}, {0: "added", 1: "not added"}, ["out1"], moves=[go("out1", tag="no basket", ms=1400)])
show("Cleo adds the ink at 14:20, 16 minutes after the view. Too late: the answer stays **no**.", "14:20", {}, {0: "added", 1: "not added"}, ["add1"], moves=[go("add1", tag="Cleo 14:20", ms=1400)])
