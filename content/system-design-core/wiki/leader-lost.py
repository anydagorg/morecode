"""The node with the list dies just after Kofi's win."""

from visuals import at, go, scene, step

OLD, NEW = "12,400", "12,500"

s = scene(wide=(680, 310), narrow=(340, 440))
s.part("board", "server", at(70, 134), at(170, 44), name="Board service")
s.part("main", "cache", at(340, 60, value=(0, 72), badge=(0, -46)), at(70, 190, value=(0, 72), badge=(0, -46)), name="Main list")
s.part("copy", "cache", at(340, 210, value=(0, 72), badge=(0, -46)), at(262, 190, value=(0, 72), badge=(0, -46)), name="Copy")
s.part("db", "database", at(600, 134, value=(0, 72)), at(170, 354, value=(0, 72)), name="Database")
s.wire("w", "board", "main", points=[(104, 124), (200, 124), (200, 60), (302, 60)], narrow={"points": [(136, 34), (30, 34), (30, 152)]})
s.wire("w2", "board", "copy", points=[(104, 144), (200, 144), (200, 210), (302, 210)], narrow={"points": [(204, 34), (324, 34), (324, 190), (300, 190)]})
s.wire("follow", "main", "copy", points=[(378, 60), (424, 60), (424, 200), (378, 200)], narrow={"points": [(108, 190), (224, 190)]})
s.wire("again", "db", "copy", points=[(566, 144), (470, 144), (470, 220), (378, 220)], narrow={"points": [(204, 354), (262, 354), (262, 280)]})

step(
    "Kofi's 12,500 is in the main list. The copy gets it **a moment later**.",
    s.draw(now="w", filled={"main": 3, "copy": 3}, values={"main": (NEW, "now"), "copy": OLD, "db": NEW}, hidden=["w2", "again"], moves=[go("w", tag=NEW)]),
)
step(
    "In that moment the main node dies. **The copy never heard of it.**",
    s.draw(bad=["main", "follow"], filled={"copy": 3}, values={"copy": OLD, "db": NEW}, badges={"main": ("lost", "bad")}, hidden=["w", "w2", "again"]),
)
step(
    "The copy takes over. The board works, but Kofi's last win is missing.",
    s.draw(now="w2", bad="main", filled={"copy": 3}, values={"copy": (OLD, "bad"), "db": NEW}, badges={"main": ("lost", "bad"), "copy": "main now"}, hidden=["w", "follow", "again"]),
)
step(
    "The database sends every total of the last minutes again. Kofi has his 12,500.",
    s.draw(now="again", bad="main", filled={"copy": 3}, values={"copy": (NEW, "done"), "db": NEW}, badges={"main": ("lost", "bad"), "copy": "main now"}, hidden=["w", "follow"], moves=[go("again", tag="totals", ms=1600)]),
)
step(
    "A lower total changes nothing, so extra ones are safe. **A list can be rebuilt.**",
    s.draw(bad="main", filled={"copy": 3}, values={"copy": NEW, "db": (NEW, "now")}, badges={"main": ("lost", "bad"), "copy": "main now"}, hidden=["w", "follow"]),
)
