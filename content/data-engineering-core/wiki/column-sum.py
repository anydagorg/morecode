"""One sum over 100 million sales: every row of a row store, then one column of a column store."""

from visuals import at, go, scene, step

SALES, COLUMNS, VALUE = 100_000_000, 20, 8
GB = SALES * COLUMNS * VALUE / 1e9
assert (GB, GB / COLUMNS) == (16, 0.8)

ROWS = [("sale 1", "DE · pen · 2 · …"), ("sale 2", "FR · ink · 1 · …"), ("sale 3", "DE · pad · 4 · …"), (f"{SALES - 3:,} more", "…")]
COLS = [("country", "DE · FR · DE …"), ("product", "pen · ink · pad…"), ("quantity", "2 · 1 · 4 …"), (f"{COLUMNS - 3} more columns", "…")]

s = scene(wide=(680, 286), narrow=(340, 446))
s.part("rows", "none", (124, 18), (124, 174), name="Row store")
s.part("cols", "none", (556, 18), (230, 174), name="Column store")
s.part("q", "server", at(340, 140, badge=(0, -50)), at(170, 72, badge=(0, -50)), name="Query", note="SUM(quantity)")
Y, BELOW = [62, 124, 186, 248], [222, 282, 342, 402]
values = {}
for side, x, narrow_x, lines in (("r", 124, 84, ROWS), ("c", 556, 256, COLS)):
    for i, (name, value) in enumerate(lines):
        s.part(f"{side}{i}", "block", at(x, Y[i], size=(228, 54)), at(narrow_x, BELOW[i], size=(160, 54)), name=name)
        values[f"{side}{i}"] = value
for i, (turn, enter) in enumerate([(274, 119), (262, 133), (262, 147), (274, 161)]):
    lane = 48 - i * 12
    s.wire(
        f"read{i}", f"r{i}", "q", points=[(246, Y[i]), (turn, Y[i]), (turn, enter), (306, enter)],
        through=[f"r{n}" for n in range(i)],
        narrow={"points": [(lane, BELOW[i] - 29), (lane, 90 - i * 12), (136, 90 - i * 12)]},
    )
s.wire(
    "column", "c2", "q", through=["c0", "c1"], points=[(434, Y[2]), (404, Y[2]), (404, 140), (374, 140)],
    narrow={"points": [(312, BELOW[2] - 29), (312, 72), (204, 72)]},
)
scan = [f"read{i}" for i in range(len(ROWS))]


def look(say, wires=(), **drawn):
    hidden = [wire for wire in [*scan, "column"] if wire not in wires]
    step(say, s.draw(values=values, hidden=hidden, now=list(wires), **drawn))


look("How many items did Quillby sell? The answer needs one column: `quantity`.")
look("The **row store** reads sale 1: all 20 values, to use one.", ["read0"], filled={"r0": 1}, moves=[go("read0", tag="20 values", ms=1200)])
look(
    "It does that for all 100 million sales, so it reads the **whole table**.",
    scan, filled={f"r{i}": 1 for i in range(len(ROWS))}, badges={"q": ("16 GB read", "bad")},
    moves=[go(wire, ms=1600) for wire in scan[1:]],
)
look(
    "The **column store** goes straight to `quantity` and leaves the rest on disk.",
    ["column"], filled={"c2": 1}, moves=[go("column", tag="quantity", ms=1200)],
)
look("One column of 20: a **20th of the reading**, and the same answer.", ["column"], filled={"c2": 1}, badges={"q": ("0.8 GB read", "done")})
