"""A still drawing: the three techniques on small lists, one to a column.

The lists are drawn as scenes: three columns of them fit beside each other, and of `lists` only two.
"""

from visuals import at, column, scene, still

NODE = (32, 28)
HEIGHT = 68  # the same for all, so that the rows of the columns line up
XS = (24, 100, 176)


def nodes(places, names=()):
    """Nodes in their places. `names` are the pointers, each (name, x)."""
    s = scene(wide=(200, HEIGHT))
    for id, (x, y) in places.items():
        s.part(id, "block", at(x, y, size=NODE))
    for i, (name, x) in enumerate(names):
        s.part(f"name{i}", "none", (x, 48), name=name)
    return s


def row(*links, names=(), done=None):
    """Three nodes in a row, with these links."""
    s = nodes({str(i + 1): (x, 18) for i, x in enumerate(XS)}, names)
    for a, b in links:
        s.wire(a + b, a, b)
    return s.draw(done=done)


def two(*links, done=None):
    """The lists 1 → 3 and 2, one above the other, with these links."""
    places = {"1": (XS[0], 18), "2": (XS[1], 52), "3": (XS[2], 18)}
    s = nodes(places)
    for a, b in links:
        (x, y), (to_x, to_y) = places[a], places[b]
        side = 20 if y == to_y else 18
        slope = 0 if y == to_y else (12 if to_y > y else -12)
        s.wire(a + b, a, b, points=[(x + side, y + slope), (to_x - side, to_y - slope)])
    return s.draw(done=done)


slow, fast = 0, 0
while fast + 2 < len(XS):
    slow, fast = slow + 1, fast + 2
assert (slow, fast) == (1, 2), "slow is in the middle when fast is at the end"

still(
    "Find the picture that looks like your question. No node moves, only links or pointers do.",
    column(
        row("12", "23"),
        row("21", "32", done=["21", "32"]),
        title="Reversing",
        note="A list, or a part of it, turned around.",
    ),
    column(
        row("12", "23", names=[("slow, fast", 40)]),
        row(
            "12",
            "23",
            names=[("slow", XS[slow]), ("fast", XS[fast])],
            done="2",
        ),
        title="Fast and slow",
        note="The middle, a place from the end, or a loop.",
    ),
    column(
        two("13"),
        two("12", "23", done=["12", "23"]),
        title="Merging",
        note="One list from several, or a new first node.",
    ),
)
