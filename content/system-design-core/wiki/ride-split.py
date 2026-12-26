"""One search when the positions are split by driver, and when they are split by city."""

from visuals import at, column, scene, still

NODES, SEARCHES, POSITIONS, BIGGEST, EVERY = 20, 1_000, 500_000, 100_000, 4
assert SEARCHES * NODES == 20_000
assert POSITIONS / NODES == BIGGEST / EVERY == 25_000 == 50_000 / 2
X = [54, 160, 266]


def split(title, note, names, values, asked, badge, bad):
    s = scene(wide=(320, 300))
    s.part("ask", "server", at(160, 40, badge=(98, 0)), name="Clara's search")
    for i, name in enumerate(names):
        s.part(f"n{i}", "cache", at(X[i], 196, value=(0, 72)), name=name)
    for i in range(3):
        way = [(160, 104), (160, 158)] if i == 1 else [(160 + (i - 1) * 14, 104), (160 + (i - 1) * 14, 128), (X[i], 128), (X[i], 158)]
        s.wire(f"w{i}", "ask", f"n{i}", points=way)
    used = [f"w{i}" for i in asked]
    return column(
        s.draw(**{"bad" if bad else "now": used}, hidden=[f"w{i}" for i in range(3) if i not in asked], filled={f"n{i}": 3 for i in asked}, values={f"n{i}": value for i, value in enumerate(values)}, badges={"ask": badge}),
        title=title, note=note,
    )


still(
    "Clara's search in Porto, with 3 of the 20 nodes drawn.",
    split("Split by driver", "Porto's drivers are everywhere, so every search asks all 20 nodes.", ["Node 1", "Node 2", "Node 20"], ["some Porto"] * 3, [0, 1, 2], ("20 asks", "bad"), True),
    split("Split by city", "One node has everyone in Porto. A search asks nobody else.", ["Node 1", "Node 2", "Node 20"], ["Madrid", "Porto", "Lyon"], [1], ("1 ask", "done"), False),
)
