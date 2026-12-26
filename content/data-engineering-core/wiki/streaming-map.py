"""One click goes into a log, and two readers take it from there, each at its own pace."""

from visuals import at, go, scene, step

s = scene(wide=(680, 280), narrow=(340, 456))
s.part("phone", "phone", at(56, 130, badge=(6, -48)), at(170, 42, badge=(82, 0)), name="Quillby app")
s.part("log", "queue", at(214, 130, 1.1, badge=(0, -40)), at(170, 166, 1.1, badge=(104, 0)), name="Log")
s.part("counter", "server", at(400, 56, 0.9), at(80, 268, 0.9), name="Counter")
s.part("loader", "server", at(400, 196, 0.9), at(260, 268, 0.9), name="Loader")
s.part("dash", "browser", at(604, 56, 0.9, value=(0, 66)), at(80, 376, 0.9, value=(0, 66)), name="Dashboard")
s.part("wh", "table", at(604, 196, 0.9, value=(0, 66)), at(260, 376, 0.9, value=(0, 66)), name="Warehouse")
s.wire("send", "phone", "log", points=[(80, 130), (168, 130)], narrow={"points": [(170, 104), (170, 138)]})
s.wire("live", "log", "counter", points=[(260, 122), (310, 122), (310, 56), (370, 56)], narrow={"points": [(124, 166), (80, 166), (80, 232)]})
s.wire("hourly", "log", "loader", points=[(260, 138), (310, 138), (310, 196), (370, 196)], narrow={"points": [(170, 230), (170, 268), (230, 268)]})
s.wire("draw", "counter", "dash", points=[(430, 56), (566, 56)], narrow={"points": [(80, 326), (80, 346)]})
s.wire("load", "loader", "wh", points=[(430, 196), (568, 196)], narrow={"points": [(260, 326), (260, 348)]})
WIRES = {"send", "live", "hourly", "draw", "load"}


def show(say, on, views, table, **drawn):
    step(say, s.draw(now=on, hidden=sorted(WIRES - set(on)), values={"dash": f"{views} pen views", "wh": table}, **drawn))


OLD = "up to 14:00"
show("14:03. Mia opens the pen's page on her phone. The app sends a **click**.", ["send"], 2, OLD, badges={"phone": "1 click"}, moves=[go("send", tag="Mia: pen", ms=1200)])
show("The **log** adds it at the end, behind all the clicks that came before.", ["send"], 2, OLD, badges={"log": ("+ 1 click", "done")})
show("A **counter** reads the log all the time. Seconds later the dashboard has one more.", ["live", "draw"], 3, OLD, moves=[go("live", "draw", tag="Mia: pen", ms=2200)])
show("At 15:00 a **loader** reads the same log, for the warehouse. It takes the whole hour.", ["hourly", "load"], 41, "up to 15:00", moves=[go("hourly", "load", tag="1 hour", ms=2200)])
show("Clicks **never end**. So when is a count of them finished? That is the hard part.", [], 41, "up to 15:00", badges={"log": "no end"})
