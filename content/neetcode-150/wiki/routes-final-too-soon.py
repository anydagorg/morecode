"""A still drawing: a cost taken as final when its node goes into the heap, and when it comes out."""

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
g = graph(places, list(costs))


def way(route, mark):
    edges = list(zip(route, route[1:]))
    cost = sum(costs[edge] for edge in edges)
    return cost, g.draw(**{mark: [*route, *edges]}, labels=costs | {route[-1]: cost})


early, wrong = way("ace", "bad")
late, right = way("acde", "done")
to_d = costs["a", "c"] + costs["c", "d"]
assert (early, late) == (9, 8) and to_d < early, "`d` comes out before `e`, and improves it"

still(
    f"`e` goes into the heap with {early}. But `d`, with {to_d}, comes out before it.",
    column(wrong, title="Final when it goes in", note=f"`e` keeps {early}, the first way found."),
    column(right, title="Final when it comes out", note=f"`d` came first: `{to_d} + 1 = {late}`."),
)
