"""Detect Squares: the inputs of its cases (scripts/content/build_cases.py). No source has any, so
they are all here. A case's one argument is its calls.
"""

import random

TOP = 1000


def calls(text):
    """`"a:1,1 c:1,4"` as calls: add(point) and count(point)."""
    names = {"a": "add", "c": "count"}
    return [
        [names[kind], [int(n) for n in point.split(",")]]
        for kind, point in (item.split(":") for item in text.split())
    ]


def mixed(rng, count, side, scale=1, share=0.6):
    """`count` calls on a grid of `side` by `side` points, `scale` apart, so squares are common."""
    return [
        [
            "add" if rng.random() < share else "count",
            [rng.randrange(side) * scale, rng.randrange(side) * scale],
        ]
        for _ in range(count)
    ]


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [calls("a:1,1 a:4,1 a:4,4 c:1,4 c:2,2")],
    [calls("a:0,0 a:0,2 a:2,0 a:2,0 c:2,2")],
    [calls("a:3,3 a:5,3 a:3,5 a:5,5 c:3,3 c:4,4")],
]


def _edges():
    """Inputs of our own: no square, rectangles, every side of the query, copies, and random."""
    yield [calls("c:0,0")]
    yield [calls("a:5,5 a:5,5 a:5,5 c:5,5")]
    # A rectangle that is not a square.
    yield [calls("a:0,0 a:4,0 a:4,2 c:0,2")]
    # Only two of the three other corners.
    yield [calls("a:0,0 a:2,0 c:0,2 a:2,2 c:0,2")]
    # A square turned by 45 degrees does not count.
    yield [calls("a:1,0 a:2,1 a:1,2 c:0,1")]
    # One square in each of the four directions from the query.
    yield [calls("a:3,5 a:5,3 a:3,3 a:5,7 a:7,5 a:7,7 a:3,7 a:7,3 c:5,5")]
    # Two sizes along one diagonal.
    yield [calls("a:0,1 a:1,0 a:1,1 a:0,3 a:3,0 a:3,3 c:0,0")]
    # Copies of every corner multiply.
    yield [calls("a:0,0 a:0,0 a:0,1 a:0,1 a:0,1 a:1,0 a:1,1 a:1,1 c:1,1 c:0,0")]
    yield [calls(f"a:0,0 a:{TOP},0 a:0,{TOP} c:{TOP},{TOP}")]
    rng = random.Random("morecode:squares:small")
    for count, side, scale in (
        (10, 2, 1),
        (20, 3, 1),
        (30, 3, 5),
        (50, 4, 1),
        (80, 5, 100),
        (120, 4, 333),
        (200, 8, 1),
    ):
        for _ in range(3):
            yield [mixed(rng, count, side, scale)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    return len(calls) <= 3000 and all(
        len(point) == 2 and all(0 <= n <= TOP for n in point) for _, point in calls
    )


def large(rng):
    """All 3000 calls, with many points to choose from."""
    yield [mixed(rng, 3000, 10)]
    yield [mixed(rng, 3000, 100, 10)]
    yield [mixed(rng, 3000, TOP + 1)]
    # Half to add, half to count, on a tiny grid: huge numbers of copies.
    yield [mixed(rng, 1500, 3, 500, 1.0) + mixed(rng, 1500, 3, 500, 0.0)]


# A second solution of our own: a count of each distinct point, and for every size of square in
# every direction the product of its three corners.
ALTERNATIVE = """
class DetectSquares:
    def __init__(self):
        self.seen = Counter()

    def add(self, point):
        self.seen[tuple(point)] += 1

    def count(self, point):
        qx, qy = point
        seen = self.seen.get
        total = 0
        for side in range(1, 1001):
            for dx in (side, -side):
                beside = seen((qx + dx, qy))
                if not beside:
                    continue
                for dy in (side, -side):
                    total += beside * seen((qx, qy + dy), 0) * seen((qx + dx, qy + dy), 0)
        return total
"""
