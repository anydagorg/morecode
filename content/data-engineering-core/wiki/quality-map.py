"""One morning of a table: loaded aside, checked, published, watched. Then the morning it isn't."""

from visuals import at, go, scene, step

s = scene(wide=(680, 262), narrow=(340, 404))
s.part("run", "server", at(60, 62, badge=(0, -48)), at(60, 52, badge=(76, -18)), name="Nightly run")
s.part("aside", "block", at(244, 62, size=(150, 56)), at(250, 52, size=(140, 56)), name="staging")
s.part("check", "shield", at(420, 62, badge=(0, -48)), at(250, 162, badge=(0, -46)), name="Checks")
s.part("table", "block", at(594, 62, size=(150, 56)), at(80, 162, size=(140, 56)), name="orders")
s.part("report", "browser", at(594, 192, value=(0, 62)), at(80, 304, value=(0, 62)), name="Report")
s.part("watch", "clock", at(244, 192, badge=(0, -44)), at(250, 304, badge=(0, -46)), name="Monitor")
s.wire("load", "run", "aside", points=[(96, 62), (162, 62)], narrow={"points": [(96, 52), (173, 52)]})
s.wire("test", "aside", "check", points=[(326, 62), (384, 62)], narrow={"points": [(250, 87), (250, 104)]})
s.wire("publish", "check", "table", points=[(456, 62), (512, 62)], narrow={"points": [(212, 162), (157, 162)]})
s.wire("read", "table", "report", points=[(594, 97), (594, 150)], narrow={"points": [(80, 197), (80, 262)]})
s.wire("ask", "watch", "report", label="how old?", points=[(280, 192), (548, 192)], narrow={"points": [(214, 304), (126, 304)], "label_at": (136, 292)})
WIRES = ["load", "test", "publish", "read", "ask"]


def show(say, on, aside, table, report, **drawn):
    step(say, s.draw(hidden=[w for w in WIRES if w not in on], values={"aside": aside, "table": table, "report": report}, **drawn))


OLD, NEW = "up to Sunday", "up to Monday"
show("02:00 on Tuesday. The run loads Monday's orders into **staging**, which no report reads.", ["load"], "Monday's orders", OLD, OLD, now="load", moves=[go("load", tag="Monday")], filled={"aside": 1})
show("**Checks** look at them before anyone else does: all there, each once, values that can be true.", ["load", "test"], "Monday's orders", OLD, OLD, now=["test", "check"], filled={"aside": 1})
show("They pass, so Monday is **published**. Reports show it from now on.", ["load", "test", "publish", "read"], "Monday's orders", NEW, NEW, now=["publish", "read"], badges={"check": ("pass", "done")}, filled={"table": 1})
show("07:00. A **monitor** beside the pipeline asks how old the report's data is. All is well.", ["read", "ask"], "empty", NEW, NEW, now=["watch", "ask"], badges={"watch": ("on time", "done")}, filled={"table": 1})
show("On a morning when the run **never started**, no check ran. The monitor is the one to say so.", ["read", "ask"], "empty", OLD, OLD, now=["watch", "ask"], bad="run", badges={"run": ("didn't run", "bad"), "watch": ("too old", "bad")})
