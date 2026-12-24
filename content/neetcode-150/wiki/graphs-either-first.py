"""A still drawing: of two tasks that are ready, either may be taken first."""

from visuals import array, column, graph, still

places = {"a": (0, 0), "b": (0, 2), "c": (1, 1), "d": (2, 0), "e": (2, 2), "f": (3, 1)}
edges = [("a", "c"), ("b", "c"), ("b", "e"), ("c", "d"), ("d", "f"), ("e", "f")]
g = graph(places, edges, directed=True)


def waits(taken):
    return {n: sum(b == n and a not in taken for a, b in edges) for n in places if n not in taken}


def order_from(first, other):
    order = [first, other]
    for i, _ in enumerate(places):  # as the page's template does it
        left = waits(order[: i + 1])
        order += [n for n, count in left.items() if count == 0 and n not in order]
    assert all(order.index(a) < order.index(b) for a, b in edges)
    return order


def taking(first, other):
    left = waits([first])
    assert left[other] == 0, "the other one is still ready"
    gone = [(a, b) for a, b in edges if a == first]
    return column(
        g.draw(done=[first, *gone], open=[n for n in left if left[n] == 0], labels=left),
        array(order_from(first, other), done=0),
        title=f"Take {first} first",
        note=f"`{other}` still waits for nothing.",
    )


assert order_from("a", "b") == list("abcedf") and order_from("b", "a") == list("baecdf")
still(
    "Taking one task never makes another wait longer. Below each graph is a right order.",
    taking("a", "b"),
    taking("b", "a"),
)
