"""A still drawing: one graph with costs, and what each of the three techniques finds in it."""

from itertools import combinations, permutations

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


def along(route):
    """The edges of a route, each as `costs` has it."""
    return [edge if edge in costs else edge[::-1] for edge in zip(route, route[1:])]


def total(edges):
    return sum(costs[edge] for edge in edges)


def connects(edges):
    reached = {"a"}
    for _ in places:
        reached |= {node for edge in edges if reached & set(edge) for node in edge}
    return len(reached) == len(places)


routes = [
    along(("a", *between, "e"))
    for n in range(4)
    for between in permutations("bcd", n)
    if all(edge in costs for edge in along(("a", *between, "e")))
]
trees = [edges for edges in combinations(costs, len(places) - 1) if connects(edges)]


def lowest(ways):
    """The cheapest of them, which has to be the only one."""
    best = min(ways, key=total)
    assert sum(total(way) == total(best) for way in ways) == 1
    return best


def drawn(edges, title, asks):
    nodes = {node for edge in edges for node in edge}
    note = f"{asks}: {total(edges)}."
    return column(g.draw(done=[*nodes, *edges], labels=costs), title=title, note=note)


still(
    "The same five places and costs, with three questions. The answers are in green.",
    drawn(lowest(routes), "Cheapest route", "The cheapest from `a` to `e`"),
    drawn(lowest(trees), "Connect everything cheaply", "The lowest total for all"),
    drawn(
        lowest([route for route in routes if len(route) <= 2]),
        "Limited stops",
        "To `e`, one stop at most",
    ),
)
