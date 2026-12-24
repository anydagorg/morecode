"""A still drawing: what is known after one round and after two, one flight further each time."""

from math import inf

from visuals import column, graph, still

places = {"a": (0, 1), "b": (1, 0), "c": (1, 2), "d": (2, 1), "e": (3, 2)}
costs = {
    ("a", "b"): 2,
    ("a", "c"): 3,
    ("b", "c"): 2,
    ("b", "d"): 7,
    ("c", "d"): 4,
    ("c", "e"): 6,
    ("d", "e"): 1,
}
g = graph(places, list(costs), directed=True)


def after(rounds):
    """The cost of each place, and the flight that gave it."""
    best, came = dict.fromkeys(places, inf) | {"a": 0}, {}
    for _ in range(rounds):
        before = best.copy()
        for (a, b), cost in costs.items():
            if before[a] + cost < best[b]:
                best[b], came[b] = before[a] + cost, (a, b)
    return best, came


(one, first), (two, second) = after(1), after(2)
assert one == {"a": 0, "b": 2, "c": 3, "d": inf, "e": inf}
assert two == {"a": 0, "b": 2, "c": 3, "d": 7, "e": 9}
assert [b for b in second if b not in first] == ["d", "e"]

still(
    "`d` to `e` can't be used in round 2: after round 1, nobody was in `d` yet.",
    column(
        g.draw(done=["a", *first, *first.values()], labels=costs | one),
        title="After round 1",
        note="One flight from `a`.",
    ),
    column(
        g.draw(
            done=["a", *first, *first.values()],
            now=[new for b in second if b not in first for new in (b, second[b])],
            labels=costs | two,
        ),
        title="After round 2",
        note="One more, from `b` or `c`.",
    ),
)
