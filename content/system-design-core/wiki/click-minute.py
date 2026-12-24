"""Five clicks on one ad become a count for each minute, and the click sent twice counts once."""

from collections import Counter

from visuals import at, column, scene, still

CLICKS = [("14:05:12", 81), ("14:05:13", 81), ("14:05:40", 84), ("14:06:03", 90), ("14:06:31", 93)]
seen, counts, again = set(), Counter(), []
for i, (time, view) in enumerate(CLICKS):
    if view in seen:
        again.append(i)
        continue
    seen.add(view)
    counts[time[:5]] += 1
assert again == [1]
assert counts == {"14:05": 2, "14:06": 2}

HIGH = 56
WIDE = [76 + i * 132 for i in range(5)]
NARROW = [(58, 34), (170, 34), (282, 34), (114, 262), (226, 262)]
s = scene(wide=(680, 210), narrow=(340, 412))
for i, (time, _) in enumerate(CLICKS):
    s.part(f"c{i}", "block", at(WIDE[i], 34, size=(118, HIGH), badge=(0, 50)), at(*NARROW[i], size=(104, HIGH), badge=(0, 50)), name=time)
BINS = {"14:05": ((208, 174), (170, 160)), "14:06": ((538, 174), (170, 378))}
for name, (wide, narrow) in BINS.items():
    s.part(f"m{name[-1]}", "block", at(*wide, size=(150, HIGH)), at(*narrow, size=(150, HIGH)), name=name)
for i, (time, _) in enumerate(CLICKS):
    if i in again:
        continue
    (x, y), (nx, ny) = BINS[time[:5]]
    side = 40 if WIDE[i] > x else -40
    a, top = NARROW[i]
    s.wire(
        f"w{i}", f"c{i}", f"m{time[4]}",
        points=[(WIDE[i], 70), (WIDE[i], 114), (x + side, 114), (x + side, 138)],
        narrow={"points": [(a, top + 36), (a, ny - 54), (nx + side, ny - 54), (nx + side, ny - 36)]},
    )
values = {f"c{i}": f"view {view}" for i, (_, view) in enumerate(CLICKS)}
values |= {f"m{name[-1]}": f"{n} clicks" for name, n in counts.items()}
still(
    "Five of an ad's clicks. One was sent twice, so four count, two in each minute.",
    column(s.draw(now=["w0", "w2", "w3", "w4"], bad="c1", filled={"m5": 1, "m6": 1}, values=values, badges={"c1": ("sent twice", "bad")})),
)
