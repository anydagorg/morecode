"""A still drawing: one graph with costs, and three things that "cheap" can mean in it."""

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


def cost(a, b):
    return costs.get((a, b)) or costs.get((b, a))


def total(route):
    return sum(cost(a, b) for a, b in zip(route, route[1:]))


routes = [
    ("a", *between, "e")
    for n in range(4)
    for between in permutations("bcd", n)
    if all(cost(x, y) for x, y in zip(("a", *between), (*between, "e")))
]


def connects(edges):
    reached = {"a"}
    for _ in places:
        reached |= {node for edge in edges if reached & set(edge) for node in edge}
    return len(reached) == len(places)


cheapest = min(routes, key=total)
one_stop = min((route for route in routes if len(route) <= 3), key=total)
trees = [edges for edges in combinations(costs, len(places) - 1) if connects(edges)]
network = min(trees, key=lambda edges: sum(costs[edge] for edge in edges))
assert (total(cheapest), total(one_stop)) == (8, 9)
assert sum(total(route) == 8 for route in routes) == sum(total(r) == 9 for r in routes if len(r) <= 3) == 1
assert sum(costs[edge] for edge in network) == 9
assert sum(sum(costs[edge] for edge in edges) == 9 for edges in trees) == 1


def drawn(title, nodes, edges):
    return column(g.draw(done=[*nodes, *edges], labels=costs), title=title)


def along(route):
    return list(zip(route, route[1:]))


still(
    f"Five places, three questions, the answers in green. The cheapest way from a to e costs {total(cheapest)}. "
    f"Joining all five costs {sum(costs[e] for e in network)} in total, but that is not the cheapest way "
    f"to e. With one stop at most, the cheapest way to e costs {total(one_stop)}.",
    drawn("Cheapest from a to e", cheapest, along(cheapest)),
    drawn("Connect all", list(places), network),
    drawn("At most one stop", one_stop, along(one_stop)),
)
