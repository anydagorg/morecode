"""Where the two answers go when the rows are split by the one who swipes, and when split by pair."""

from visuals import at, column, scene, still

COUNT, PEAK = 16, 21_000
assert round(PEAK / COUNT, -2) == 1_300


def split(title, note, homes, badge, bad):
    s = scene(wide=(310, 256))
    X = [78, 232]
    for i, name in enumerate(["Maya's yes", "Jonas's yes"]):
        s.part(f"a{i}", "block", at(X[i], 34, size=(130, 56)), name=name)
    places = X if len(homes) == 2 else [155]
    for i, (x, home) in enumerate(zip(places, homes)):
        s.part(f"d{i}", "database", at(x, 162, badge=(155 - x, 76)), name=f"Database {home}")
    for i in range(2):
        if len(homes) == 2:
            s.wire(f"w{i}", f"a{i}", f"d{i}", points=[(X[i], 70), (X[i], 123)])
        else:
            end = 155 + (i * 24 - 12)
            s.wire(f"w{i}", f"a{i}", "d0", points=[(X[i], 70), (X[i], 96), (end, 96), (end, 123)])
    return column(
        s.draw(**{"bad" if bad else "now": ["w0", "w1"]}, values={"a0": "to Jonas", "a1": "to Maya"}, badges={"d0": badge}),
        title=title, note=note,
    )


assert all(1 <= n <= COUNT for n in (3, 11, 7))
still(
    f"{COUNT} databases share the rows. Where do the two answers land?",
    split("Split by who swipes", "Finding a match needs two databases to agree.", [3, 11], ("two databases", "bad"), True),
    split("Split by pair", "One row, one database. Who Maya has seen is now spread over all of them.", [7], ("one row", "done"), False),
)
