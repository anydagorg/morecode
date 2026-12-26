"""Adaptive query execution cuts a skewed partition into pieces, and reads the other side again for each."""

from math import ceil

from visuals import at, go, scene, step

BYTES = 100 * 86_400 * 365 * 500
TASKS, CORES, SPEED = 200, 160, 100e6
heavy_key = BYTES * 22 // 100
median = (BYTES - heavy_key) / TASKS
heavy = heavy_key + median
PROFILES = 4e9
profiles_part = PROFILES / TASKS
assert round(median / 1e9, 2) == 6.15 and round(profiles_part / 1e6) == 20
assert heavy > 5 * median and heavy > 256 * 2**20  # both of Spark's limits, factor 5 and 256 MB
target = max(64 * 2**20, median)  # the average of the partitions that are not skewed
pieces = ceil(heavy / target)
assert pieces == 58 and round(heavy / pieces / 1e9) == 6
total = TASKS - 1 + pieces
assert total == 257 and ceil(total / CORES) == 2 and round(2 * median / SPEED / 60) == 2

s = scene(wide=(680, 270), narrow=(340, 460))
s.part("big", "block", at(96, 110, size=(160, 80), badge=(46, -42)), at(170, 40, size=(230, 66), badge=(100, -24)), name="the reseller's")
s.part("prof", "block", at(96, 222, size=(160, 66)), at(170, 118, size=(230, 66)), name="profiles part")
Y, SLIM = [38, 104, 170, 236], [204, 276, 348, 420]
NAMES = ["piece 1", "piece 2", "piece 3", "55 more"]
for i, name in enumerate(NAMES):
    s.part(f"p{i}", "block", at(512, Y[i], size=(260, 58)), at(196, SLIM[i], size=(220, 62)), name=name)
    s.wire(f"w{i}", "big", f"p{i}", points=[(177, 96 + i * 8), (250 + i * 14, 96 + i * 8), (250 + i * 14, Y[i] - 10), (381, Y[i] - 10)], narrow={"points": [(54, 56 - i * 12), (40 - i * 10, 56 - i * 12), (40 - i * 10, SLIM[i] - 12), (84, SLIM[i] - 12)]})
    s.wire(f"c{i}", "prof", f"p{i}", points=[(177, 214 + i * 8), (350 - i * 14, 214 + i * 8), (350 - i * 14, Y[i] + 12), (381, Y[i] + 12)], narrow={"points": [(289, 142 - i * 12), (318 + i * 6, 142 - i * 12), (318 + i * 6, SLIM[i] + 12), (308, SLIM[i] + 12)]})
CUTS, COPIES = [f"w{i}" for i in range(4)], [f"c{i}" for i in range(4)]


def show(say, big, pieces_hold, on=(), **drawn):
    values = {f"p{i}": pieces_hold for i in range(4)} | {"big": big, "prof": "20 MB"}
    step(say, s.draw(values=values, hidden=sorted(set(CUTS + COPIES) - set(on)), now=list(on), **drawn))


show("The shuffle has written its files, so Spark now knows **how large each partition is**.", "353 GB", "not cut")
show("353 GB is over 5 times the median, 6 GB, and over 256 MB: Spark calls it **skewed**.", "353 GB", "not cut", badges={"big": ("skewed", "bad")})
show("It cuts the clicks into **58 pieces** of about 6 GB, a task each.", "353 GB", "6 GB of clicks", CUTS, moves=[go(w, ms=1600) for w in CUTS])
show("Every piece needs the reseller's profile, so each task **reads the same 20 MB** again.", "353 GB", "6 GB + 20 MB", CUTS + COPIES, moves=[go(w, ms=1600) for w in COPIES])
show("257 tasks of about a minute on 160 cores: done in **2 minutes**, not 59.", "58 tasks", "about 1 minute", filled={f"p{i}": 1 for i in range(4)})
