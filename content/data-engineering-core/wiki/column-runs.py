"""Run-length encoding of ten countries: useless in the order of arrival, small once sorted."""

from itertools import groupby

from visuals import at, go, scene, step

ARRIVED = ["DE", "FR", "DE", "ES", "FR", "DE", "DE", "FR", "ES", "DE"]


def runs(values):
    return [(value, len(list(same))) for value, same in groupby(values)]


ordered = sorted(ARRIVED)
pairs = runs(ordered)
assert len(runs(ARRIVED)) == 9 and pairs == [("DE", 5), ("ES", 2), ("FR", 3)]

# The whole table, sorted by day and then by country.
DAYS, COUNTRIES, SALES, VALUE, PAIR = 1_000, 10, 100_000_000, 8, 16
before, after = SALES * VALUE, DAYS * COUNTRIES * PAIR
assert (before, after) == (800_000_000, 160_000) and before // after == 5_000

s = scene(wide=(680, 236), narrow=(340, 272))
s.part("col", "none", at(50, 66, badge=(4, -30)), at(36, 18, badge=(90, 0)), name="country")
s.part("kept", "none", at(50, 164, badge=(290, 56)), at(40, 132, badge=(130, 122)), name="stored as")
X, SLIM = [124 + i * 54 for i in range(10)], [20 + i * 33.3 for i in range(10)]
for i in range(10):
    s.part(f"s{i}", "none", at(X[i], 36, value=(0, 28)), at(SLIM[i], 52, value=(0, 26)), name=str(i + 1))
start = 0
for n, (value, times) in enumerate(pairs, 1):
    middle = start + (times - 1) / 2
    x, slim = X[0] + middle * 54, SLIM[0] + middle * 33.3
    s.part(value, "block", at(x, 164, size=(84, 54)), at(slim, 192, size=(72, 54)), name=f"pair {n}")
    s.wire(f"to{value}", f"s{start}", value, points=[(x, 80), (x, 129)], narrow={"points": [(slim, 94), (slim, 157)]})
    start += times
wires = [f"to{value}" for value, _ in pairs]


def show(say, values, packed=False, **drawn):
    held = {f"s{i}": value for i, value in enumerate(values)}
    held |= {value: f"{value} × {times}" if packed else "empty" for value, times in pairs}
    step(say, s.draw(values=held, hidden=() if packed else wires, filled={value: 1 for value, _ in pairs} if packed else {}, **drawn))


show("Ten sales of one day, in the order they came. Look at their `country`.", ARRIVED)
show("**Run-length encoding** keeps a value once, with its count. 9 runs here, so no gain.", ARRIVED, badges={"col": ("9 runs", "bad")})
show("**Sort the sales by country** and equal values sit side by side: 3 runs.", ordered, badges={"col": ("3 runs", "done")})
show("Each run becomes one **pair**: 3 pairs in place of 10 values.", ordered, True, now=wires, moves=[go(wire) for wire in wires])
show(
    "All 1,000 days, sorted by day and country: `country` is **5,000 times smaller**.",
    ordered, True, now=wires, badges={"kept": ("800 MB → 160 KB", "done")},
)
