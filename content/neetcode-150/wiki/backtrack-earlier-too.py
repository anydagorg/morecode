"""A still drawing: an order that begins with `b` needs the `a` that stands before it."""

from visuals import column, graph, still

items = "abc"
places = {"b": (0.5, 0), "ba": (0, 1), "bc": (1, 1), "bac": (0, 2), "bca": (1, 2)}


def below(chosen, may_follow):
    """The partial answers from `chosen` on, itself first."""
    found = [chosen]
    for x in items:
        if x not in chosen and may_follow(chosen[-1], x):
            found += below(chosen + x, may_follow)
    return found


def drawn(nodes, **marks):
    return graph({n: places[n] for n in nodes}, [(n[:-1], n) for n in nodes[1:]]).draw(**marks)


later, unused = below("b", lambda last, x: x > last), below("b", lambda last, x: True)
assert later == ["b", "bc"] and unused == ["b", "ba", "bac", "bc", "bca"]
full = [n for n in unused if len(n) == len(items)]
assert not any(len(n) == len(items) for n in later)

still(
    "Orders of `a`, `b` and `c` that begin with `b`.",
    column(
        drawn(later, bad="bc"),
        title="Only later items may follow",
        note="After `c` nothing is left: no `a`.",
    ),
    column(
        drawn(unused, done=full),
        title="Any unused item may follow",
        note="`a` can still come: two orders.",
    ),
)
