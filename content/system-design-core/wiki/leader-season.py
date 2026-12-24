"""The night of 31 March: two lists, and a result that arrives late."""

from visuals import at, go, scene, step

s = scene(wide=(680, 300), narrow=(340, 460))
s.part("clock", "none", at(80, 40, value=(0, 26)), at(170, 20, value=(0, 26)), name="Time, UTC")
s.part("board", "server", at(80, 150), at(170, 112), name="Board service")
s.part("march", "cache", at(370, 60, value=(0, 72), badge=(0, -46)), at(70, 236, value=(0, 72), badge=(0, -46)), name="March list")
s.part("april", "cache", at(370, 200, value=(0, 72)), at(270, 236, value=(0, 72)), name="April list")
s.part("db", "database", at(590, 60, value=(0, 72)), at(70, 394, value=(94, 0)), name="Database")
s.wire("m", "board", "march", points=[(114, 140), (220, 140), (220, 60), (332, 60)], narrow={"points": [(136, 112), (30, 112), (30, 198)]})
s.wire("a", "board", "april", points=[(114, 160), (220, 160), (220, 200), (332, 200)], narrow={"points": [(204, 112), (270, 112), (270, 198)]})
s.wire("copy", "march", "db", points=[(408, 60), (556, 60)], narrow={"points": [(70, 324), (70, 355)]})

FULL = "30M players"
step(
    "31 March, 23:59. Results go into the list named **`2027-03`**.",
    s.draw(now="m", filled={"march": 3}, values={"clock": "23:59", "march": FULL, "april": "not there"}, hidden=["copy", "a"], moves=[go("m", tag="+100")]),
)
step(
    "00:00. A result for April comes. **Redis makes the new list by itself.**",
    s.draw(now="a", filled={"march": 3, "april": 1}, values={"clock": ("00:00", "now"), "march": FULL, "april": ("1 player", "now")}, hidden="copy", moves=[go("a", tag="+60")]),
)
step(
    "00:02. A race that ended at 23:59 arrives late. **Its own time picks the list.**",
    s.draw(now="m", filled={"march": 3, "april": 2}, values={"clock": "00:02", "march": (FULL, "now"), "april": "70,000 players"}, hidden="copy", moves=[go("m", tag="23:59, +100", ms=1600)]),
)
step(
    "00:10. March is **closed**. Its places are copied to the database, for the prizes.",
    s.draw(now="copy", filled={"march": 3, "april": 2}, values={"clock": "00:10", "march": FULL, "april": "350,000 players", "db": ("final places", "done")}, badges={"march": "closed"}, hidden="m", moves=[go("copy", tag="places", ms=1600)]),
)
step(
    "Later the March list is deleted. **A new season is a new name, not a big reset.**",
    s.draw(filled={"april": 3}, values={"clock": "a week later", "march": "deleted", "april": "20M players", "db": "final places"}, hidden=["copy", "m"]),
)
