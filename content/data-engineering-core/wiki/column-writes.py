"""New sales on their way into a column store: one by one, then as a batch."""

from visuals import at, go, scene, step

COLUMNS, A_DAY = 20, 100_000
assert COLUMNS * A_DAY == 2_000_000

s = scene(wide=(680, 290), narrow=(340, 390))
s.part("shop", "server", at(60, 62, badge=(40, -50)), at(46, 64, badge=(22, -51)), name="Shop")
s.part("wait", "block", at(126, 236, size=(190, 60), badge=(0, -44)), at(78, 328, size=(146, 56), badge=(0, 44)), name="Waiting")
NEW = [("country", "FR"), ("product", "pen"), ("quantity", "1"), (f"{COLUMNS - 3} more columns", "…")]
Y, SLIM = [36, 108, 180, 252], [36, 104, 172, 240]
for i, (name, _) in enumerate(NEW):
    s.part(f"c{i}", "block", at(570, Y[i], size=(200, 54)), at(252, SLIM[i], size=(160, 54)), name=name)
    s.wire(
        f"one{i}", "shop", f"c{i}",
        points=[(94, 36 + i * 12), (440 - i * 16, 36 + i * 12), (440 - i * 16, Y[i]), (462, Y[i])],
        narrow={"points": [(80, 48 + i * 12), (140 - i * 12, 48 + i * 12), (140 - i * 12, SLIM[i]), (164, SLIM[i])]},
    )
    s.wire(
        f"all{i}", "wait", f"c{i}",
        points=[(229, 216 + i * 12), (380 + i * 16, 216 + i * 12), (380 + i * 16, Y[i]), (462, Y[i])],
        narrow={"points": [(104 + i * 12, 292), (104 + i * 12, SLIM[i]), (164, SLIM[i])]},
    )
s.wire("hold", "shop", "wait", points=[(60, 120), (60, 198)], narrow={"points": [(46, 122), (46, 292)]})
ones, batch = [f"one{i}" for i in range(4)], [f"all{i}" for i in range(4)]
new = {f"c{i}": value for i, (_, value) in enumerate(NEW)}
full = {f"c{i}": 1 for i in range(4)}
kept = {f"c{i}": "100M values" for i in range(4)}  # what each column holds already

step(
    "Someone in France buys a pen: **one new sale**, with 20 values.",
    s.draw(hidden=[*ones, *batch, "hold"], badges={"shop": "1 new sale"}, values=kept | {"wait": "nothing yet"}),
)
step(
    "A column store has to cut it up: **one value for each column**.",
    s.draw(now=ones, hidden=[*batch, "hold"], filled=full, values=new | {"wait": "nothing yet"}, badges={"shop": "20 writes"}, moves=[go(wire, ms=1400) for wire in ones]),
)
step(
    "One by one, the 100,000 sales of a day are **2 million** small writes.",
    s.draw(bad=ones, hidden=[*batch, "hold"], values=kept | {"wait": "nothing yet"}, badges={"shop": ("2M writes", "bad")}),
)
step(
    "So new sales **wait together** first, all in one place.",
    s.draw(now="hold", hidden=[*ones, *batch], filled={"wait": 1}, values=kept | {"wait": "100,000 sales"}, moves=[go("hold", tag="sales")]),
)
step(
    "The batch is sorted, compressed and written **a column at a time**: 20 large writes.",
    s.draw(now=batch, hidden=[*ones, "hold"], filled=full, values={"wait": "empty again"} | {f"c{i}": "+ 100,000" for i in range(4)}, badges={"wait": ("20 writes", "done")}, moves=[go(wire, ms=1400) for wire in batch]),
)
