"""A still drawing: joining two groups by telling every node, and by moving one leader."""

from visuals import column, graph, still

places = {"a": (1.5, 0), "b": (0, 1), "c": (1, 1), "d": (3.5, 1), "e": (2, 2), "f": (3, 2)}
before = {"b": "a", "c": "a", "e": "d", "f": "d"}


def top(leader, node):
    while node in leader:
        node = leader[node]
    return node


def joined(changes, **words):
    leader = before | changes
    assert {top(leader, node) for node in places} == {"a"}, "one group"
    edges = list(leader.items())
    return column(graph(places, edges, directed=True).draw(now=list(changes.items())), **words)


still(
    "The group of `d` joins the group of `a`. Arrows lead to the leader, and the marked ones are new.",
    joined(
        {"d": "a", "e": "a", "f": "a"},
        title="Tell every node",
        note="Three new arrows for three nodes.",
    ),
    joined(
        {"d": "a"},
        title="Tell the leader",
        note="One new arrow. `e` goes by `d` to `a`.",
    ),
)
