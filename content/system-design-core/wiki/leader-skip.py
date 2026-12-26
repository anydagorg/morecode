"""How a sorted set finds the place of Kofi among six players: long jumps first."""

from visuals import at, go, scene, step

# The best first: points in thousands, and how many lines pass each player.
PLAYERS = [("Ana", 88, 1), ("Ben", 71, 2), ("Ida", 46, 3), ("Tom", 30, 1), ("Eva", 19, 2), ("Kofi", 12, 1)]
LINES = 3
points = [k for _, k, _ in PLAYERS]
assert points == sorted(points, reverse=True)
tall = [LINES] + [lines for _, _, lines in PLAYERS]


def path(target):
    """The jumps to a player, from the top line down: (line, from, to), 0 being the start."""
    here, jumps = 0, []
    for line in reversed(range(LINES)):
        while True:
            after = next((i for i in range(here + 1, len(tall)) if tall[i] > line), None)
            if after is None or after > target:
                break
            jumps.append((line, here, after))
            here = after
    return jumps


jumps = path(len(PLAYERS))
assert jumps == [(2, 0, 3), (1, 3, 5), (0, 5, 6)]
assert [b - a for _, a, b in jumps] == [3, 2, 1] and len(PLAYERS) == 6

HIGH = [56, 78, 100]  # of a player on one, two and three lines
LINE = [28, 67, 89]  # of each line, from the floor
FLOOR = 148
WIDE, NARROW = (64, 92, 62), (26, 48, 36)  # the first middle, the way to the next, the width
s = scene(wide=(680, 224), narrow=(340, 224))
for i, lines in enumerate(tall):
    high = HIGH[lines - 1]
    places = [at(first + i * pitch, FLOOR - high / 2, size=(w, high)) for first, pitch, w in (WIDE, NARROW)]
    s.part(f"p{i}", "block", *places, name=PLAYERS[i - 1][0] if i else "Top")
s.part("sum", "none", at(340, 176, value=(0, 26)), at(170, 176, value=(0, 26)), name="Players passed")


def points_of(layout, a, b, line):
    first, pitch, w = layout
    y = FLOOR - LINE[line]
    return [(first + pitch * a + w / 2 + 2, y), (first + pitch * b - w / 2 - 2, y)]


for line in range(LINES):
    stops = [i for i, lines in enumerate(tall) if lines > line]
    for a, b in zip(stops, stops[1:]):
        s.wire(f"w{line}{a}", f"p{a}", f"p{b}", points=points_of(WIDE, a, b, line), narrow={"points": points_of(NARROW, a, b, line)})

shown = {f"p{i}": f"{k}k" for i, (_, k, _) in enumerate(PLAYERS, 1)}


def draw(passed, mark, full, **more):
    return s.draw(values=shown | {"sum": (passed, mark)}, filled={full: 1}, **more)


step(
    "Six players, the best first. Some are also stops on **faster lines** above.",
    draw("0", None, "p0"),
)
step(
    "Start on the fastest line. **One jump passes 3 players** and lands on Ida.",
    draw("3", "now", "p3", now="w20", moves=[go("w20", tag="+3")]),
)
step(
    "No more stops on that line. One line lower, a jump passes **2 more**.",
    draw("3 + 2 = 5", "now", "p5", now="w13", moves=[go("w13", tag="+2")]),
)
step(
    "On the slowest line it is **1 step** to Kofi. He is 6th.",
    draw("5 + 1 = 6", "done", "p6", now="w05", moves=[go("w05", tag="+1")]),
)
step(
    "3 jumps, not 6. **With 30 million players it takes about 50 steps.**",
    draw("6th place", "done", "p6", now=["w20", "w13", "w05"]),
)
