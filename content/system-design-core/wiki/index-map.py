"""The same eight restaurants in Paris, found by a geohash, a quadtree and an R-tree."""

from visuals import at, column, scene, still

SIDE, EDGE = 240, 8
SPOTS = [(134, 46), (166, 42), (214, 22), (206, 92), (36, 40), (84, 94), (156, 160), (206, 212)]


def geohash(lat, lon, length):
    """As everyone computes it: halve the longitude, then the latitude, and so on."""
    ranges, values, bits = [[-180.0, 180.0], [-90.0, 90.0]], (lon, lat), ""
    for i in range(length * 5):
        low, high = ranges[i % 2]
        middle = (low + high) / 2
        above = values[i % 2] >= middle
        bits += "1" if above else "0"
        ranges[i % 2] = [middle, high] if above else [low, middle]
    return "".join("0123456789bcdefghjkmnpqrstuvwxyz"[int(bits[i : i + 5], 2)] for i in range(0, len(bits), 5))


# The map is two by two of the cells that five characters name.
CELL = 180 / 2**12
assert CELL == 360 / 2**13
WEST, NORTH = int((2.33 + 180) / CELL) * CELL - 180, (int((48.86 + 90) / CELL) + 1) * CELL - 90


def code(x, y):
    half = SIDE / 2
    return geohash(NORTH - y / half * CELL, WEST + x / half * CELL, 5)


def crosses(points, x, y, side):
    """The middle of each square that a quadtree splits: one that holds over one restaurant."""
    inside = [(a, b) for a, b in points if x <= a < x + side and y <= b < y + side]
    if len(inside) < 2:
        return []
    half = side / 2
    parts = [crosses(inside, x + dx, y + dy, half) for dx in (0, half) for dy in (0, half)]
    return [(x + half, y + half, half), *(one for part in parts for one in part)]


def city(title, note, lines, labels=(), chosen=()):
    """The map with `lines` over it, each a list of points."""
    s = scene(wide=(SIDE + 2 * EDGE, SIDE + 2 * EDGE))
    for i, (x, y) in enumerate(SPOTS):
        s.part(f"r{i}", "block", at(EDGE + x, EDGE + y, size=(10, 10)))
    for i, (name, x, y) in enumerate(labels):
        s.part(f"c{i}", "none", (EDGE + x, EDGE + y), name=name)
    frame = [(0, 0), (SIDE, 0), (SIDE, SIDE), (0, SIDE), (0, 0)]
    for i, line in enumerate([frame, *lines]):
        s.wire(f"w{i}", "r0", "r1", plain=True, points=[(EDGE + x, EDGE + y) for x, y in line])
    return column(s.draw(filled={f"r{i}": 1 for i in range(len(SPOTS))}, now=list(chosen)), title=title, note=note)


def cross(x, y, half):
    return [[(x - half, y), (x + half, y)], [(x, y - half), (x, y + half)]]


half = SIDE / 2
cells = [(code(x + half / 2, y + half / 2), x, y) for x in (0, half) for y in (0, half)]
assert len({name for name, *_ in cells}) == 4 and len({name[:4] for name, *_ in cells}) == 1
for x, y in SPOTS:
    assert any(code(x, y) == name and a <= x < a + half and b <= y < b + half for name, a, b in cells)

splits = crosses(SPOTS, 0, 0, SIDE)

GROUPS = [SPOTS[i : i + 2] for i in range(0, len(SPOTS), 2)]
boxes = []
for group in GROUPS:
    left, right = min(x for x, _ in group) - 14, max(x for x, _ in group) + 14
    top, bottom = min(y for _, y in group) - 14, max(y for _, y in group) + 14
    boxes.append([(left, top), (right, top), (right, bottom), (left, bottom), (left, top)])

still(
    "The same eight restaurants in Paris, cut up in three ways.",
    city(
        "Geohash", f"Cells of one size, each with a name. All four start with {cells[0][0][:4]}.",
        cross(half, half, half), labels=[(name, x + 28, y + half - 12) for name, x, y in cells],
    ),
    city("Quadtree", "Four squares, split again only where it is crowded.", [line for one in splits for line in cross(*one)]),
    city("R-tree", "Rectangles around the ones that are close together.", boxes),
)
