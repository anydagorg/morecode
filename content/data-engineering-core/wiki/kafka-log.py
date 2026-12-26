"""Clicks are appended to a log, and two readers go through it, each at an offset of its own."""

from visuals import at, go, scene, step

CLICKS = ["Ben: pen", "Cleo: ink", "Ben: pad", "Dan: pen", "Mia: ink", "Cleo: pen"]
N = range(len(CLICKS))

s = scene(wide=(680, 290), narrow=(340, 424))
s.part("shop", "server", (48, 48), at(80, 38, 0.9, beside=True), name="Shop")
X, Y = [106 + i * 104 for i in N], [106 + i * 58 for i in N]
for i in N:
    s.part(f"c{i}", "block", at(X[i], 142, size=(98, 54)), at(170, Y[i], size=(112, 52)), name=str(i))
s.part("counter", "server", at(60, 246, 0.9, beside=True, value=(76, 24)), at(48, 210, 0.9, value=(0, 72)), name="Counter")
s.part("loader", "server", at(420, 246, 0.9, beside=True, value=(76, 24)), at(294, 210, 0.9, value=(0, 72)), name="Loader")
for i in N:
    s.wire(f"add{i}", "shop", f"c{i}", points=[(80, 42 + i % 2 * 12), (X[i], 42 + i % 2 * 12), (X[i], 109)], narrow={"points": [(152, 32 + i % 2 * 12), (252 - i % 2 * 12, 32 + i % 2 * 12), (252 - i % 2 * 12, Y[i]), (232, Y[i])]})
    s.wire(f"live{i}", f"c{i}", "counter", points=[(X[i] - 10, 175), (X[i] - 10, 192), (60, 192), (60, 212)], narrow={"points": [(108, Y[i]), (92, Y[i]), (92, 210), (77, 210)]})
s.wire("all", "c0", "loader", points=[(X[0] + 10, 175), (X[0] + 10, 200), (420, 200), (420, 212)], through=[], narrow={"points": [(232, Y[0]), (252, Y[0]), (252, 210), (265, 210)]})
WIRES = {f"{kind}{i}" for kind in ("add", "live") for i in N} | {"all"}
state = {"written": 3, "counter": 3, "loader": 0}


def show(say, on=(), **drawn):
    held = {f"c{i}": CLICKS[i] if i < state["written"] else "empty" for i in N}
    held |= {id: f"offset {state[id]}" for id in ("counter", "loader")}
    step(say, s.draw(values=held, filled={f"c{i}": 1 for i in range(state["written"])}, now=list(on), hidden=sorted(WIRES - set(on)), **drawn))


state["written"] = 4
show("Dan looks at a pen. The shop **appends** the click to the end of the log, at offset 3.", ["add3"], moves=[go("add3", tag="Dan: pen", ms=1500)])
state["counter"] = 4
show("The **counter** reads it at once. Its offset is now 4: the next click it will read.", ["live3"], moves=[go("live3", tag="Dan: pen", ms=1500)])
state.update(written=6, counter=6)
show("Two more clicks come in. The counter keeps up, and stands at offset 6.", ["add4", "add5"], moves=[go("add4", ms=1500), go("add5", ms=1700)])
state["loader"] = 6
show("The **loader** comes once an hour. It starts at its own offset, 0, and reads all six.", ["all"], moves=[go("all", tag="6 clicks", ms=2000)])
assert state["counter"] == state["loader"] == state["written"]
show("Reading took nothing away. All six clicks are **still in the log**.")
