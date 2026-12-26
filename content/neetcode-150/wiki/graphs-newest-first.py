"""A still drawing: `pop()` takes the newest node first and finds a long way round."""

from collections import deque
from itertools import pairwise

from visuals import column, graph, still

places = {"a": (0, 1), "b": (1, 0), "c": (1, 2), "d": (2, 2), "e": (2, 0)}
edges = [("a", "b"), ("a", "c"), ("c", "d"), ("d", "e"), ("b", "e")]
near = {node: [b if a == node else a for a, b in edges if node in (a, b)] for node in places}


def search(take):
    """The steps to each node, and the way to `e`."""
    steps, came, queue = {"a": 0}, {}, deque(["a"])
    while queue:
        node = take(queue)
        for other in near[node]:
            if other not in steps:
                steps[other], came[other] = steps[node] + 1, node
                queue.append(other)
    way = ["e"]
    while way[-1] != "a":
        way.append(came[way[-1]])
    return steps, [*way, *pairwise(way)]


(long, round_), (short, straight) = search(deque.pop), search(deque.popleft)
assert long["e"] == 3 and short["e"] == 2

g = graph(places, edges)
still(
    "How many steps from `a` to `e`? The coloured way is the one that was found first.",
    column(
        g.draw(bad=round_, labels=long),
        title="pop takes the newest",
        note="After `a` comes `c`, then `d`. `e` gets 3.",
    ),
    column(
        g.draw(done=straight, labels=short),
        title="popleft takes the oldest",
        note="After `a` comes `b`. `e` gets 2.",
    ),
)
