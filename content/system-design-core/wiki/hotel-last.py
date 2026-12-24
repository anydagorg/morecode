"""Ines and Viktor both need the last garden double on Friday, and the version of its row decides.

Ran on Postgres 18 at its default level, Read Committed: Viktor's UPDATE waits for Ines's commit,
then changes 0 rows."""

from visuals import at, go, scene, step

s = scene(wide=(680, 300), narrow=(340, 414))
s.part("ines", "server", at(110, 62, value=(0, 72), badge=(140, -22)), at(76, 74, value=(0, 72), badge=(0, -52)), name="Ines's booking")
s.part("viktor", "server", at(110, 206, value=(0, 72), badge=(140, 22)), at(264, 74, value=(0, 72), badge=(0, -52)), name="Viktor's booking")
s.part("row", "database", at(540, 134, value=(0, 72), badge=(0, -52)), at(170, 302, value=(0, 72), badge=(94, 0)), name="Friday 5 March")
s.wire("a", "ines", "row", points=[(144, 62), (360, 62), (360, 122), (506, 122)], narrow={"points": [(76, 160), (76, 212), (156, 212), (156, 263)]})
s.wire("b", "viktor", "row", points=[(144, 206), (360, 206), (360, 146), (506, 146)], narrow={"points": [(264, 160), (264, 212), (184, 212), (184, 263)]})

left, version = 1, 7


def row():
    return f"{left} left, v{version}"


def write(seen):
    """Take the room if the row is still as it was read: the number of rows changed."""
    global left, version
    if version != seen[1]:
        return 0
    left, version = seen[0] - 1, version + 1
    return 1


ines = viktor = (left, version)
saw = f"read v{version}"
step(
    "Friday has one garden double left. Both servers read it: **1 left, version 7**.",
    s.draw(
        now=["a", "b"], back=["a", "b"], values={"row": row(), "ines": saw, "viktor": saw},
        moves=[go("-a", tag="1 left, v7", ms=1700), go("-b", tag="1 left, v7", ms=1700)],
    ),
)
old = row()
assert write(ines) == 1 and row() == "0 left, v8"
step(
    "Ines's write is first: take it **if the version is still 7**. It is.",
    s.draw(now="a", values={"row": (old, "now"), "ines": saw, "viktor": saw}, badges={"ines": "1 row changed", "row": "locked"}, moves=[go("a", tag="take 1 if v7", ms=1700)]),
)
step(
    "Viktor's write also says \"if version 7\". The row is locked, so it waits.",
    s.draw(open="b", values={"row": old, "ines": saw, "viktor": saw}, badges={"ines": "1 row changed", "row": "locked", "viktor": "waits"}, moves=[go("b", tag="take 1 if v7", ms=1700)]),
)
step(
    "Ines's booking commits. Now the row says 0 left, **version 8**.",
    s.draw(now="a", open="b", values={"row": (row(), "now"), "ines": saw, "viktor": saw}, badges={"ines": ("booked", "done"), "viktor": "waits"}, moves=[go("a", tag="commit")]),
)
assert write(viktor) == 0
step(
    "Viktor's write looks for version 7 and finds 8. **It changes nothing.**",
    s.draw(bad="b", values={"row": row(), "ines": saw, "viktor": (saw, "bad")}, badges={"ines": ("booked", "done"), "viktor": ("0 rows changed", "bad")}),
)
viktor = (left, version)
assert viktor == (0, 8)
step(
    "His server starts again and reads 0 left. **One room, one guest.**",
    s.draw(
        now="b", back="b", values={"row": row(), "ines": saw, "viktor": "read v8"}, badges={"ines": ("booked", "done"), "viktor": ("Friday is full", "bad")},
        moves=[go("-b", tag="0 left, v8", ms=1700)],
    ),
)
