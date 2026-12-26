"""Every click goes to a batch layer and to a speed layer, and a query adds their answers."""

from visuals import at, go, scene, step

HOUR, DAY = 40, 960  # the pen put in a basket: assumed, and even all day
assert HOUR * 24 == DAY
BEFORE = 8 * DAY  # Sunday 1 to Sunday 8 November
MONDAY = 23 * HOUR  # up to Monday 23:00
assert (BEFORE, MONDAY, BEFORE + MONDAY) == (7_680, 920, 8_600)

s = scene(wide=(680, 320), narrow=(340, 480))
s.part("log", "queue", at(60, 160), at(170, 30), name="clicks")
s.part("files", "file", (196, 68), (80, 122), name="all clicks")
s.part("batch", "server", at(340, 68, 0.9), at(80, 224, 0.9), name="Batch layer")
s.part("speed", "server", at(340, 242, 0.9), at(260, 224, 0.9), name="Speed layer")
s.part("bview", "block", at(486, 68, size=(150, 58)), at(80, 332, size=(148, 58)), name="batch view")
s.part("sview", "block", at(486, 242, size=(150, 58)), at(260, 332, size=(148, 58)), name="speed view")
s.part("ask", "browser", at(620, 155, value=(-90, 0)), at(170, 404, 0.9, value=(0, 62)), name="Query")
s.wire("keep", "log", "files", points=[(60, 130), (60, 68), (168, 68)], narrow={"points": [(128, 30), (80, 30), (80, 86)]})
s.wire("fast", "log", "speed", points=[(60, 220), (60, 242), (308, 242)], narrow={"points": [(212, 30), (260, 30), (260, 188)]})
s.wire("run", "files", "batch", points=[(226, 68), (308, 68)], narrow={"points": [(80, 176), (80, 188)]})
s.wire("b", "batch", "bview", points=[(372, 68), (404, 68)], narrow={"points": [(80, 280), (80, 296)]})
s.wire("f", "speed", "sview", points=[(372, 242), (404, 242)], narrow={"points": [(260, 280), (260, 296)]})
s.wire("qb", "bview", "ask", points=[(562, 68), (620, 68), (620, 118)], narrow={"points": [(80, 366), (80, 404), (132, 404)]})
s.wire("qs", "sview", "ask", points=[(562, 242), (620, 242), (620, 228)], narrow={"points": [(260, 366), (260, 404), (208, 404)]})
WIRES = {"keep", "fast", "run", "b", "f", "qb", "qs"}


def show(say, batch=None, speed=None, total=None, on=(), **drawn):
    values = {"bview": batch or "not yet", "sview": speed or "not yet", "ask": total or "no answer"}
    filled = ({"bview": 1} if batch else {}) | ({"sview": 1} if speed else {})
    step(say, s.draw(values=values, filled=filled, now=list(on), hidden=sorted(WIRES - set(on)), **drawn))


B, S = f"to Sun: {BEFORE:,}", f"Mon: {MONDAY:,}"
show("How often was the pen put in a basket since 1 November? Each click goes **both ways**.", on=["keep", "fast"], moves=[go("keep", tag="click", ms=1300), go("fast", tag="click", ms=1300)])
show("The **batch layer** recomputes from all stored clicks each night: 7,680 up to Sunday.", B, on=["run", "b"], moves=[go("run", tag="all clicks", ms=1500)])
show("The **speed layer** counts what the batch hasn't reached: 920 on Monday up to 23:00.", B, S, on=["fast", "f"], moves=[go("fast", tag="+1", ms=1200)])
show("A **query** adds the two: 7,680 + 920 = **8,600**.", B, S, f"{BEFORE + MONDAY:,}", on=["qb", "qs"], moves=[go("qb", tag="7,680", ms=1500), go("qs", tag="920", ms=1500)])
