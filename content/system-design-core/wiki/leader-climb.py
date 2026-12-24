"""Kofi wins one race and climbs past 150,000 players."""

from visuals import at, go, scene, step

PLAYERS = 30_000_000
# Places near Kofi's score, by score.
STAIRS = [(12_400, 3_750_000), (12_450, 3_675_000), (12_500, 3_600_000)]
WIN = 100
passed = STAIRS[0][1] - STAIRS[2][1]
assert STAIRS[0][0] + WIN == STAIRS[2][0]
assert passed == 150_000 and passed // WIN == 1_500

s = scene(wide=(680, 286), narrow=(340, 396))
WIDE = [(100, 244), (290, 194), (480, 144)]
NARROW = [(212, 356), (212, 256), (212, 156)]
for i, ((points, place), wide, narrow) in enumerate(zip(STAIRS, WIDE, NARROW)):
    s.part(f"s{i}", "block", at(*wide, size=(168, 58), badge=(0, -46)), at(*narrow, size=(172, 58), badge=(-150, 0)), name=f"Place {place:,}")
s.part("top", "block", at(592, 32, size=(168, 58)), at(212, 40, size=(172, 58)), name="Place 1")
s.wire("climb", "s0", "s2", points=[(100, 206), (100, 130), (388, 130)], narrow={"points": [(306, 356), (328, 356), (328, 156), (306, 156)]})

values = {f"s{i}": f"{points:,} points" for i, (points, _) in enumerate(STAIRS)} | {"top": "88,400 points"}
step(
    "Kofi has 12,400 points this season. That is **place 3,750,000** of 30 million.",
    s.draw(filled={"s0": 1}, values=values, badges={"s0": ("Kofi", "now")}, hidden="climb"),
)
step(
    "He wins a race and gets **100 points**.",
    s.draw(filled={"s0": 1}, values=values, badges={"s0": ("Kofi +100", "done")}, hidden="climb"),
)
step(
    "Now he has 12,500, and is ahead of **150,000 more players**.",
    s.draw(now="climb", filled={"s2": 1}, values=values, badges={"s2": ("Kofi", "now")}, moves=[go("climb", tag="Kofi", ms=1800)]),
)
step(
    "Each of them falls one place. **So don't store places: work them out when asked.**",
    s.draw(filled={"s2": 1}, values=values, badges={"s2": ("Kofi", "done"), "s1": ("1 lower", "bad"), "s0": ("1 lower", "bad")}, hidden="climb"),
)
