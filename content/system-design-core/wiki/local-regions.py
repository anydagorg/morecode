"""Lea's basket when the stock is split by product, and when it is split by region."""

from visuals import at, column, scene, still

ITEMS = ["Candles", "Cake mix", "Lemonade"]
X = [54, 160, 266]


def split(title, note, names, home, badge, bad):
    """`home` is the database of each item."""
    s = scene(wide=(320, 316))
    for i, name in enumerate(ITEMS):
        s.part(f"i{i}", "block", at(X[i], 34, size=(98, 56), badge=(0, 0)), name=name)
    for i, name in enumerate(names):
        s.part(f"d{i}", "database", at(X[i], 200, badge=(106, 88)), name=name)
    for i, to in enumerate(home):
        end = X[to] + (i - to) * 18
        way = [(X[i], 70), (X[i], 161)] if end == X[i] else [(X[i], 70), (X[i], 112), (end, 112), (end, 161)]
        s.wire(f"w{i}", f"i{i}", f"d{to}", points=way)
    used = sorted(set(home))
    wires = [f"w{i}" for i in range(3)]
    return column(
        s.draw(**({"bad": wires} if bad else {"now": wires}), values={f"i{i}": "Mill Lane" for i in range(3)}, badges={"d0": badge}),
        title=title, note=note,
    )


LETTERS = ["A to F", "G to K", "L to Z"]
by_product = [next(i for i, name in enumerate(LETTERS) if name[0] <= item[0] <= name[-1]) for item in ITEMS]
assert by_product == [0, 0, 2]
still(
    "The three items of Lea's basket, all from Mill Lane.",
    split("Split by product", "One order needs two databases to agree.", LETTERS, by_product, ("two databases", "bad"), True),
    split("Split by region", "All shops near Lea are in one database.", ["North", "West", "South"], [1, 1, 1], ("one transaction", "done"), False),
)
