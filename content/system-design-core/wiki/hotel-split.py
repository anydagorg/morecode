"""Ines's three nights when the data is split by night, and when it is split by hotel."""

from visuals import at, column, scene, still

NIGHTS = ["Thu 4", "Fri 5", "Sat 6"]
X = [54, 160, 266]
HOTELS = ["Group 1", "Group 2", "Group 3"]


def split(title, note, names, home, badge, bad):
    """`home` is the database of each night."""
    s = scene(wide=(320, 316))
    for i, name in enumerate(NIGHTS):
        s.part(f"i{i}", "block", at(X[i], 34, size=(98, 56)), name=name)
    for i, name in enumerate(names):
        s.part(f"d{i}", "database", at(X[i], 200, badge=(106, 88)), name=name)
    for i, to in enumerate(home):
        end = X[to] + (i - to) * 18 if len(set(home)) == 1 else X[to]
        way = [(X[i], 70), (X[i], 161)] if end == X[i] else [(X[i], 70), (X[i], 112), (end, 112), (end, 161)]
        s.wire(f"w{i}", f"i{i}", f"d{to}", points=way)
    wires = [f"w{i}" for i in range(3)]
    return column(
        s.draw(**({"bad": wires} if bad else {"now": wires}), values={f"i{i}": "Hotel Alba" for i in range(3)}, badges={"d0": badge}),
        title=title, note=note,
    )


still(
    "Where the three nights of Ines's stay end up.",
    split("Split by night", "One stay needs three databases to agree, and one of them gets every Friday.", ["Thursdays", "Fridays", "Saturdays"], [0, 1, 2], ("three databases", "bad"), True),
    split("Split by hotel", "A stay is always in one hotel, so it stays in one database.", HOTELS, [1, 1, 1], ("one transaction", "done"), False),
)
