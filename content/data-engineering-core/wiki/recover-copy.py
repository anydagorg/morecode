"""A wrong delete, found three weeks later: what a replica, old versions and a backup still have."""

from visuals import at, column, scene, still

FOUND, VERSIONS, KEPT = 21, 7, 35  # days: found after, old versions reach, backups are kept; assumed
assert VERSIONS < FOUND < KEPT

s = scene(wide=(680, 318), narrow=(340, 430))
s.part("live", "block", at(120, 162, size=(170, 60), value=(0, 48)), at(170, 40, size=(180, 56), value=(0, 48)), name="sales")
OTHERS = [("replica", "A replica", "gone in seconds"), ("old", "Old versions", f"{VERSIONS} days back"), ("backup", "A backup", f"kept {KEPT} days")]
for i, (id, name, _) in enumerate(OTHERS):
    s.part(id, "block", at(530, 62 + i * 102, size=(180, 56), value=(0, 46), badge=(0, -38)), at(214, 148 + i * 104, size=(180, 52), value=(0, 46), badge=(46, -40)), name=name)
s.wire("w0", "live", "replica", points=[(209, 148), (300, 148), (300, 62), (437, 62)], narrow={"points": [(96, 72), (96, 148), (121, 148)]})
s.wire("w1", "live", "old", points=[(209, 164), (437, 164)], narrow={"points": [(76, 40), (56, 40), (56, 252), (121, 252)]})
s.wire("w2", "live", "backup", points=[(209, 178), (300, 178), (300, 266), (437, 266)], narrow={"points": [(262, 40), (324, 40), (324, 356), (307, 356)]})

still(
    f"A wrong delete, found after {FOUND} days: the replica copied it, and only the backup goes back that far.",
    column(
        s.draw(
            values={"live": "November gone"} | {id: what for id, _, what in OTHERS},
            badges={"replica": ("gone", "bad"), "old": ("too late", "bad"), "backup": ("has it", "done")},
            bad=["live", "w0", "replica", "old"],
            done="backup",
        )
    ),
)
