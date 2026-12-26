"""Maya's stack is built before she needs it: who is near and fits, minus who she has seen."""

from visuals import at, go, scene, step

NEAR, FIT, SEEN, KEEP = 40_000, 2_600, 700, 100
new = FIT - SEEN
assert new == 1_900

s = scene(wide=(680, 280), narrow=(340, 414))
s.part("stack", "cache", at(70, 126, value=(0, 72), badge=(0, -50)), at(170, 42, value=(92, 0), badge=(92, 28)), name="Maya's stack")
s.part("builder", "server", at(300, 126, value=(0, 72)), at(170, 184, value=(92, 0)), name="Builder")
s.part("index", "block", at(560, 54, size=(170, 62)), at(84, 340, size=(148, 62)), name="People index")
s.part("seen", "cache", at(528, 190, value=(74, 0)), at(264, 326, value=(0, 72)), name="Seen by Maya")
s.wire("keep", "builder", "stack")
s.wire("find", "builder", "index", shift=-10, bend=404, narrow={"shift": -14, "bend": 268})
s.wire("drop", "builder", "seen", shift=10, bend=404, narrow={"shift": 14, "bend": 268})

base = {"index": "10M people", "seen": f"{SEEN}", "stack": "empty"}
full = {"seen": 3}
step(
    "Maya is 34. She would like to meet someone of 30 to 40, within 10 km.",
    s.draw(filled=full, values=base),
)
step(
    f"The index finds {NEAR:,} people near her. {FIT:,} of them **fit, both ways**.",
    s.draw(now="find", filled=full, values=base | {"builder": (f"{FIT:,}", "now")}, moves=[go("find", tag="who fits Maya?", round=True, ms=2200)]),
)
step(
    f"She has already seen {SEEN} of those. They go, and {new:,} are left.",
    s.draw(now="drop", filled=full, values=base | {"builder": (f"{new:,}", "now")}, moves=[go("drop", tag="seen?", round=True, ms=2000)]),
)
step(
    f"The builder puts them in order and keeps **the best {KEEP}**.",
    s.draw(now="keep", filled=full | {"stack": 3}, values=base | {"stack": (f"{KEEP} ids", "now")}, moves=[go("keep", tag=f"{KEEP} ids")]),
)
step(
    "This can take seconds, **so it is done before Maya opens the app**.",
    s.draw(filled=full | {"stack": 3}, values=base | {"stack": f"{KEEP} ids"}, badges={"stack": ("ready", "done")}),
)
