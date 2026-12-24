"""Worker A loses its network in the middle of s81. The queue gives s81 to worker B, and A comes back late."""

from visuals import at, go, scene, step

HIDE, RUN = 30, 3
row = {"verdict": None}


def write(verdict):
    """The one statement: write the verdict only if there is none."""
    if row["verdict"] is None:
        row["verdict"] = verdict
        return 1
    return 0


s = scene(wide=(690, 300), narrow=(340, 440))
s.part("clock", "clock", at(50, 48, value=(66, 0)), at(50, 36, value=(66, 0)))
s.part("line", "queue", at(80, 170, value=(0, 72)), at(170, 92, value=(0, 72)), name="Queue")
s.part("a", "server", at(340, 66, badge=(0, -50)), at(66, 226, badge=(0, 76)), name="Worker A")
s.part("b", "server", at(340, 224, badge=(0, -50)), at(274, 226, badge=(0, 76)), name="Worker B")
s.part("rows", "database", at(600, 140, value=(0, 72), badge=(0, -52)), at(170, 372, value=(92, 0), badge=(-92, 0)), name="Submission s81")
s.wire("take_a", "line", "a", points=[(124, 160), (220, 160), (220, 66), (306, 66)], narrow={"points": [(126, 92), (66, 92), (66, 186)]})
s.wire("take_b", "line", "b", points=[(124, 180), (220, 180), (220, 224), (306, 224)], narrow={"points": [(214, 92), (274, 92), (274, 186)]})
s.wire("tell_a", "a", "rows", points=[(374, 66), (470, 66), (470, 130), (566, 130)], narrow={"points": [(100, 226), (156, 226), (156, 333)]})
s.wire("tell_b", "b", "rows", points=[(374, 224), (470, 224), (470, 150), (566, 150)], narrow={"points": [(240, 226), (184, 226), (184, 333)]})

none = "no verdict"
step(
    "Worker A takes `s81`. The queue **hides it for 30 seconds** and doesn't delete it.",
    s.draw(now="take_a", values={"clock": "0 s", "line": "s81, hidden", "rows": none}, badges={"a": "running"}, moves=[go("take_a", tag="s81", ms=1400)]),
)
step(
    "After 2 seconds A **loses its network**. Nobody can tell if it is dead.",
    s.draw(bad="tell_a", values={"clock": "2 s", "line": "s81, hidden", "rows": none}, badges={"a": ("cut off", "bad")}),
)
step(
    f"At {HIDE} seconds nobody has deleted `s81`, so it **shows again**. Worker B takes it.",
    s.draw(now="take_b", values={"clock": f"{HIDE} s", "line": "s81, hidden", "rows": none}, badges={"a": ("cut off", "bad"), "b": "running"}, moves=[go("take_b", tag="s81", ms=1400)]),
)
assert write("accepted") == 1
step(
    "B writes the verdict where there was none, and **then deletes** `s81` from the queue.",
    s.draw(now="tell_b", values={"clock": f"{HIDE + RUN} s", "line": "empty", "rows": ("accepted", "now")}, badges={"a": ("cut off", "bad"), "b": ("done", "done")}, moves=[go("tell_b", tag="accepted", ms=1400), go("-take_b", tag="delete s81", ms=1400)]),
)
assert write("accepted") == 0
step(
    "A is back with its own result, and changes nothing. **Two runs, one verdict.**",
    s.draw(now="tell_a", values={"clock": "40 s", "line": "empty", "rows": ("accepted", "done")}, badges={"a": "too late", "b": ("done", "done")}, moves=[go("tell_a", tag="accepted", ms=1600)]),
)
