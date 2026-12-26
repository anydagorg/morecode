"""A bad load, the version before it, putting it back, and what a later clean-up takes away."""

from visuals import at, go, scene, step

GOOD = 1_000_000
BAD = GOOD * 100  # amounts in cents, loaded as euros
assert BAD == 100_000_000

s = scene(wide=(680, 300), narrow=(340, 452))
s.part("report", "browser", at(70, 150, badge=(0, -44)), at(100, 34, badge=(120, 0)), name="Report")
for i, name in enumerate(["v3", "v4", "v5"]):
    s.part(name, "block", at(296, 50 + i * 100, size=(180, 60)), at(100, 150 + i * 116, size=(150, 60)), name=f"version {i + 3}")
s.part("good", "block", at(566, 84, size=(180, 60)), at(262, 208, size=(116, 60)), name="4 files")
s.part("bad", "block", at(566, 216, size=(180, 60)), at(262, 328, size=(116, 60)), name="1 file")
s.wire("g3", "v3", "good", points=[(390, 50), (430, 50), (430, 74), (470, 74)], narrow={"points": [(179, 150), (262, 150), (262, 174)]})
s.wire("b4", "v4", "bad", points=[(390, 150), (430, 150), (430, 216), (470, 216)], narrow={"points": [(179, 266), (262, 266), (262, 294)]})
s.wire("g5", "v5", "good", points=[(390, 250), (450, 250), (450, 94), (470, 94)], narrow={"points": [(179, 382), (334, 382), (334, 208), (323, 208)]})
s.wire("r3", "report", "v3", points=[(112, 130), (150, 130), (150, 50), (200, 50)], narrow={"points": [(100, 90), (100, 114)]})
s.wire("r4", "report", "v4", points=[(112, 150), (200, 150)], narrow={"points": [(60, 90), (12, 90), (12, 266), (21, 266)]})
s.wire("r5", "report", "v5", points=[(112, 170), (150, 170), (150, 250), (200, 250)], narrow={"points": [(60, 90), (12, 90), (12, 382), (21, 382)]})
WIRES = ["g3", "b4", "g5", "r3", "r4", "r5"]


def show(say, on, v4=None, v5=None, bad="not written", **drawn):
    values = {
        "v3": f"€{GOOD:,}",
        "v4": v4 or "not yet",
        "v5": v5 or "not yet",
        "good": "Monday",
        "bad": bad,
    }
    filled = {part: 1 for part in ("good", "bad") if values[part] not in ("not written", "deleted")}
    step(say, s.draw(values=values, hidden=[w for w in WIRES if w not in on], filled=filled, **drawn))


show("On Tuesday, **version 3** of `sales` has €1,000,000 for Monday, in 4 files.", ["g3", "r3"], badges={"report": (f"€{GOOD:,}", "done")})
show(
    "On Wednesday night a load replaces Monday with amounts in **cents**: €100,000,000.",
    ["g3", "b4", "r4"], v4=f"€{BAD:,}", bad="in cents", now="v4", badges={"report": ("€100,000,000", "bad")}, moves=[go("b4", tag="cents")],
)
show(
    "Version 4 only stopped listing the 4 files. Ask for **version 3**, and Monday is right again.",
    ["g3", "b4", "r3"], v4=f"€{BAD:,}", bad="in cents", now=["v3", "r3"], badges={"report": (f"€{GOOD:,}", "done")}, moves=[go("r3", tag="as of 3")],
)
show(
    "**Restore** version 3: a new version 5 lists the old 4 files again. No file is copied.",
    ["g3", "b4", "g5", "r5"], v4=f"€{BAD:,}", v5=f"€{GOOD:,}", bad="in cents", now=["v5", "g5"], badges={"report": (f"€{GOOD:,}", "done")}, moves=[go("g5")],
)
show(
    "Over a week later, a **clean-up** deletes files that left the table. Version 4 can't be read.",
    ["g3", "g5", "r5"], v4="can't be read", v5=f"€{GOOD:,}", bad="deleted", badges={"report": (f"€{GOOD:,}", "done")},
)
