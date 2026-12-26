"""The products table rewritten from five files: a report reading in the middle sees part of it,
and doesn't with a staging table that is swapped in."""

from visuals import at, go, scene, step

ROWS, FILES, SEEN = 5_000, 5, 2
PART = ROWS * SEEN // FILES
assert PART == 2_000 and ROWS - PART == 3_000

s = scene(wide=(680, 300), narrow=(340, 385))
s.part("load", "server", (90, 100), (80, 46), name="the load")
s.part("live", "block", at(360, 100, size=(170, 56), badge=(0, -44)), at(250, 200, size=(140, 56), badge=(0, -44)), name="products")
s.part("new", "block", at(360, 228, size=(170, 56)), at(80, 200, size=(140, 56)), name="products_new")
s.part("report", "browser", (600, 100), (250, 320), name="a report")
s.wire("write", "load", "live", points=[(124, 100), (267, 100)], narrow={"points": [(114, 46), (195, 46), (195, 164)]})
s.wire("stage", "load", "new", points=[(90, 164), (90, 228), (267, 228)], narrow={"points": [(80, 106), (80, 164)]})
s.wire("read", "report", "live", points=[(558, 100), (453, 100)], narrow={"points": [(250, 286), (250, 236)]})
s.wire("swap", "new", "live", points=[(360, 192), (360, 136)], narrow={"points": [(158, 200), (172, 200)]})


def show(say, live, new, on, **drawn):
    hidden = [w for w in ("write", "stage", "read", "swap") if w not in on]
    step(say, s.draw(values={"live": live, "new": new}, hidden=hidden, **drawn))


show(
    "Each night `products`, 5,000 rows, is written again from 5 files. The plain way: empty it, then load.",
    "empty", "not used", on=["write"], now="write",
)
show(
    "After two files a report reads the table and finds **2,000** products. The other 3,000 are missing.",
    "2,000 rows", "not used", on=["write", "read"], badges={"live": ("partial", "bad")}, moves=[go("-read", tag="2,000")], filled={"live": 1},
)
show(
    "With a **staging** table, the files go into a new one. A report still finds yesterday's 5,000.",
    "old: 5,000", "new: 2,000", on=["stage", "read"], now="stage", moves=[go("-read", tag="5,000")], filled={"live": 1, "new": 1},
)
show(
    "All 5 files are in. Check the new table before anyone sees it: 5,000 rows, no product twice.",
    "old: 5,000", "new: 5,000", on=["stage", "read"], filled={"live": 1, "new": 1},
)
show(
    "**Swap** them in one step. A report gets yesterday's table or today's, never half of one.",
    "new: 5,000", "old: 5,000", on=["swap", "read"], now="swap", moves=[go("-read", tag="5,000")], filled={"live": 1, "new": 1},
)
