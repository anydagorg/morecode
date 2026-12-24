"""A new rule reaches two gateways, which read the changes every ten seconds."""

from visuals import at, go, scene, step

EVERY = 10
OLD, NEW = "60 a minute", "300 a minute"

s = scene(wide=(680, 292), narrow=(340, 356))
s.part("lina", "browser", at(66, 130, badge=(0, -46)), at(66, 50, badge=(0, -42)), name="Lina")
s.part("rules", "database", at(270, 130, value=(0, 72)), at(256, 50, value=(0, 72)), name="Rules")
s.part("a", "shield", at(560, 56, value=(0, 72)), at(76, 262, value=(0, 72)), name="Gateway A")
s.part("b", "shield", at(560, 204, value=(0, 72)), at(256, 262, value=(0, 72)), name="Gateway B")
s.wire("save", "lina", "rules")
s.wire("to_a", "rules", "a", points=[(304, 122), (420, 122), (420, 56), (528, 56)], narrow={"points": [(240, 148), (240, 184), (76, 184), (76, 222)]})
s.wire("to_b", "rules", "b", points=[(304, 138), (420, 138), (420, 204), (528, 204)], narrow={"points": [(256, 148), (256, 222)]})

step(
    "Each gateway keeps **a copy of the rules**, so a check never waits for them.",
    s.draw(now=["to_a", "to_b"], values={"rules": OLD, "a": OLD, "b": OLD}, moves=[go("to_a", tag=OLD), go("to_b", tag=OLD)]),
)
step(
    "Lina, who makes the surf app, buys a bigger plan. The new rule is saved **once**.",
    s.draw(now="save", values={"rules": (NEW, "now"), "a": OLD, "b": OLD}, moves=[go("save", tag=NEW)]),
)
step(
    f"Gateway A asks for changes every {EVERY} seconds. It gets the new rule first.",
    s.draw(now="to_a", values={"rules": NEW, "a": (NEW, "now"), "b": OLD}, moves=[go("-to_a", "to_a", tag="changes?", ms=2200)]),
)
step(
    "B asks a few seconds later. **A short mix of old and new does no harm.**",
    s.draw(now="to_b", values={"rules": NEW, "a": NEW, "b": (NEW, "now")}, moves=[go("-to_b", "to_b", tag="changes?", ms=2200)]),
)
