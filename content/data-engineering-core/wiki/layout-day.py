"""A folder for each day: a filter on the day opens one folder."""

from visuals import at, go, scene, step

PARQUET = 100 * 86_400 * 365 * 500 / 4
DAY = PARQUET / 365
assert round(DAY / 1e9, 2) == 1.08 and round(PARQUET / 1e9) == 394

s = scene(wide=(680, 270), narrow=(340, 470))
s.part("q", "block", at(120, 130, size=(220, 84)), at(170, 48, size=(260, 70)), name="query")
NAMES = ["day=2026-11-10", "day=2026-11-11", "day=2026-11-12", "362 more days"]
Y, SLIM = [34, 98, 162, 226], [168, 248, 328, 408]
for i, name in enumerate(NAMES):
    s.part(f"d{i}", "block", at(520, Y[i], size=(250, 56)), at(200, SLIM[i], size=(250, 62)), name=name)
    s.wire(
        f"w{i}", "q", f"d{i}",
        points=[(233, 110 + i * 14), (300 + abs(1.5 - i) * 20, 110 + i * 14), (300 + abs(1.5 - i) * 20, Y[i]), (387, Y[i])],
        narrow={"points": [(39, 24 + i * 14), (32 - i * 8, 24 + i * 14), (32 - i * 8, SLIM[i]), (71, SLIM[i])]},
    )
WIRES = {f"w{i}" for i in range(4)}


def show(say, query, days, on=(), **drawn):
    values = {f"d{i}": text for i, text in enumerate(days)} | {"q": query}
    step(say, s.draw(values=values, hidden=sorted(WIRES - set(on)), now=list(on), **drawn))


ALL = ["1.08 GB"] * 3 + ["1.08 GB each"]
EVERY = {f"d{i}": 1 for i in range(4)}
show("The clicks in Parquet, **one folder for each day**: a year is 365 folders, 394 GB.", "none yet", ALL)
show("A query asks for one day: `WHERE day = '2026-11-12'`.", "day = 12 Nov", ALL)
show("Spark sees it in the folder names and **opens one folder**. The others are never read.", "day = 12 Nov", ALL, ["w2"], filled={"d2": 1}, moves=[go("w2", ms=1600)])
show("That is 1.08 GB of 394 GB. Skipping folders like this is **partition pruning**.", "day = 12 Nov", ["skipped", "skipped", "1.08 GB", "skipped"], filled={"d2": 1})
show("A query that filters on the product alone can skip none: it opens **all 365**.", "product = pen", ["read", "read", "read", "all read"], ["w0", "w1", "w2", "w3"], filled=EVERY, moves=[go(f"w{i}", ms=1600) for i in range(4)])
