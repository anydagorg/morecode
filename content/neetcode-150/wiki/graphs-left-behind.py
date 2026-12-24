"""A still drawing: linking the two nodes and not their leaders leaves a part of the group behind."""

from visuals import column, graph, still

places = {"a": (0, 0), "b": (0, 1), "c": (2, 0), "d": (2, 1)}
before = {"b": "a", "d": "c"}


def top(leader, node):
    while node in leader:
        node = leader[node]
    return node


wrong, right = before | {"d": "b"}, before | {top(before, "d"): top(before, "b")}
assert [n for n in places if top(wrong, n) != "a"] == ["c"]
assert right["c"] == "a" and all(top(right, n) == "a" for n in places)


def drawn(leader, **marks):
    return graph(places, list(leader.items()), directed=True).draw(**marks)


still(
    "`a` leads `b`, and `c` leads `d`. Now an edge connects `b` and `d`.",
    column(
        drawn(wrong, now=("d", "b"), bad="c"),
        title="d follows b",
        note="`c` is left behind, alone.",
    ),
    column(
        drawn(right, now=("c", "a"), done=list(places)),
        title="The leader c follows the leader a",
        note="All four are in one group.",
    ),
)
