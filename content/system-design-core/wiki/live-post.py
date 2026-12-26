"""Ruth's comment gets a number, is stored, and only then goes to the viewers."""

from visuals import at, go, scene, step

LAST = 89
NEXT = LAST + 1
s = scene(wide=(680, 300), narrow=(340, 340))
s.part("ruth", "phone", at(70, 56, badge=(0, 74)), at(48, 46, badge=(0, 74)), name="Ruth")
s.part("api", "server", (290, 56), (170, 46), name="Comment server")
s.part("counter", "block", at(540, 56, size=(110, 62)), at(290, 46, size=(84, 60)), name="Counter")
s.part("theo", "phone", at(70, 206, value=(0, 72)), at(48, 236, value=(0, 72)), name="Theo")
s.part("live", "server", at(290, 206, value=(0, 72)), at(170, 236, value=(0, 72)), name="Live server")
s.part("db", "database", at(540, 206, value=(0, 72)), at(290, 236, value=(0, 72)), name="Comments")
s.wire("ask", "ruth", "api")
s.wire("number", "api", "counter", narrow={})
s.wire("save", "api", "db", points=[(324, 72), (440, 72), (440, 206), (506, 206)], narrow={"points": [(188, 104), (188, 146), (290, 146), (290, 197)]})
s.wire("push", "api", "live", narrow={"points": [(154, 104), (154, 196)]})
s.wire("show", "live", "theo", narrow={})
rest = {"live": "150 viewers", "theo": f"has {LAST}"}

step(
    "Ruth asks \"What flour is that?\" under a baking video, **Rye at six**.",
    s.draw(now="ask", values=rest | {"counter": str(LAST), "db": f"1 to {LAST}"}, moves=[go("ask", tag="What flour…?")]),
)
step(
    f"The comment server takes the next number of this video: **{NEXT}**.",
    s.draw(now="number", values=rest | {"counter": (str(NEXT), "now"), "db": f"1 to {LAST}"}, moves=[go("number", tag="next?", round=True, ms=2000)]),
)
step(
    f"It **stores** comment {NEXT}, and only then tells Ruth that it is posted.",
    s.draw(
        now=["save", "ask"], back="ask", values=rest | {"counter": str(NEXT), "db": (f"1 to {NEXT}", "now")},
        badges={"ruth": ("posted", "done")}, moves=[go("save", "-save", "-ask", tag=str(NEXT), ms=2600)],
    ),
)
step(
    f"It passes {NEXT} to the **live server**, which holds the open connections.",
    s.draw(now="push", values=rest | {"counter": str(NEXT), "db": f"1 to {NEXT}"}, moves=[go("push", tag=str(NEXT))]),
)
step(
    "Theo sees it, and so do the other viewers. **Store first, show second.**",
    s.draw(now="show", values=rest | {"counter": str(NEXT), "db": f"1 to {NEXT}", "theo": (f"has {NEXT}", "done")}, moves=[go("show", tag=str(NEXT))]),
)
