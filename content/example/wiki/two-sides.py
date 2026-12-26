"""Two ways to split the same points into two groups: a straight boundary, and a tree's splits."""

import math
import random

from visuals import box, column, line, plot, point, side, still

rng = random.Random(7)
GROUPS = ("passed", "failed")
people = [(rng.uniform(1, 5), rng.uniform(4, 9), "passed") for _ in range(9)]
people += [(rng.uniform(0.5, 3.5), rng.uniform(0.5, 6), "failed") for _ in range(9)]
AXES = ("hours of study", 0, 6), ("hours of sleep", 0, 10)


def logistic(points, rate=0.1, rounds=3000):
    """Logistic regression by gradient descent: w1·x + w2·y + b is above 0 for `passed`."""
    w1 = w2 = b = 0.0
    for _ in range(rounds):
        g1 = g2 = gb = 0.0
        for x, y, group in points:
            p = 1 / (1 + math.exp(-(w1 * x + w2 * y + b)))
            error = p - (group == "passed")
            g1, g2, gb = g1 + error * x, g2 + error * y, gb + error
        n = len(points)
        w1, w2, b = w1 - rate * g1 / n, w2 - rate * g2 / n, b - rate * gb / n
    return w1, w2, b


def drawn(points, wrong):
    return [point(x, y, g, mark="bad" if wrong(x, y, g) else None) for x, y, g in points]


w1, w2, b = logistic(people)
straight = plot(
    *AXES,
    groups=GROUPS,
    points=drawn(people, lambda x, y, g: (w1 * x + w2 * y + b > 0) != (g == "passed")),
    lines=[line(lambda x: -(w1 * x + b) / w2)],
    areas=[side((w1, w2, b), group="passed"), side((-w1, -w2, -b), group="failed")],
)


def gini(points):
    share = sum(group == "passed" for *_, group in points) / len(points) if points else 0
    return 2 * share * (1 - share) * len(points)


def split(points):
    """The split on one axis that leaves the purest two sides: (axis, at, below, above)."""
    found = []
    for axis in (0, 1):
        values = sorted({p[axis] for p in points})
        for a, c in zip(values, values[1:]):
            at = round((a + c) / 2, 2)
            below = [p for p in points if p[axis] < at]
            above = [p for p in points if p[axis] >= at]
            found.append((gini(below) + gini(above), axis, at, below, above))
    return min(found)[1:]


def most(points):
    return max(GROUPS, key=lambda g: sum(group == g for *_, group in points))


def leaves(points, depth, edges):
    """The boxes of a tree `depth` splits deep: their edges, and the group most of their points
    have."""
    if depth == 0 or gini(points) == 0:
        return [(edges, most(points))]
    axis, at, below, above = split(points)
    # The split runs across the box it splits.
    ends = [edges.get(("bottom", "left")[axis]), edges.get(("top", "right")[axis])]
    ends = [ends[0] if ends[0] is not None else 0, ends[1] if ends[1] is not None else 10]
    cuts.append([(at, e) if axis == 0 else (e, at) for e in ends])
    low, high = dict(edges), dict(edges)
    low[("right", "top")[axis]], high[("left", "bottom")[axis]] = at, at
    return leaves(below, depth - 1, low) + leaves(above, depth - 1, high)


def inside(x, y, edges):
    return (edges.get("left", -1) <= x < edges.get("right", 99)) and (
        edges.get("bottom", -1) <= y < edges.get("top", 99)
    )


cuts = []
boxes = leaves(people, 2, {})


def tree(x, y):
    return next(group for edges, group in boxes if inside(x, y, edges))


splits = plot(
    *AXES,
    groups=GROUPS,
    points=drawn(people, lambda x, y, g: tree(x, y) != g),
    lines=[line(cut) for cut in cuts],
    areas=[box(**edges, group=group) for edges, group in boxes],
)

still(
    "Each side of a boundary belongs to one group: the circles passed, the squares failed. "
    "A point with a ring around it is on the wrong side.",
    column(straight, title="A straight line"),
    column(splits, title="Two splits of a tree"),
)
