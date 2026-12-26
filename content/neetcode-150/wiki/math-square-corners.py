"""A still drawing: two opposite corners say where the other two of a square must be."""

from visuals import column, still, table

(x, y), (a, b) = (1, 0), (3, 2)
size = 4
assert abs(a - x) == abs(b - y) != 0, "as far across as up"
given, others = [(x, y), (a, b)], [(x, b), (a, y)]
up = list(reversed(range(size)))


def plane(points, **state):
    """The points on squared paper, `y` going up; `state` marks some of them."""
    cells = [["●" if (c, r) in points else None for c in range(size)] for r in up]
    return table(
        cells, up, range(size), **{k: [(up.index(r), c) for c, r in v] for k, v in state.items()}
    )


still(
    "Two opposite corners fix an upright square.",
    column(
        plane(given, now=given),
        title="Choose two corners",
        note=f"They are {a - x} across and {b - y} up.",
    ),
    column(
        plane(given + others, done=others),
        title="Look up the other two",
        note=f"Only `({x}, {b})` and `({a}, {y})` fit.",
    ),
)
