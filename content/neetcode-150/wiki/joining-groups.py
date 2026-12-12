"""The graph: edges come in one at a time, and each joins two groups or closes a loop."""

from visuals import graph, play, show

places = {"a": (0, 0), "b": (1, 0), "c": (1, 1), "d": (0, 1), "e": (2, 0), "f": (2, 1)}
edges = [("a", "b"), ("c", "d"), ("b", "c"), ("a", "d"), ("e", "f"), ("c", "f")]
g = graph(places, edges)
kept, loops = [], []


def join_all(nodes, edges):
    leader = {node: node for node in nodes}
    groups = len(nodes)
    show(
        "No edge is in yet, so each node is a group of its own, and its own leader. The leader is "
        "written beside the node.",
        draw(leader),
        at=["leader =", "groups ="],
        groups=groups,
    )

    def find(node):
        while leader[node] != node:
            node = leader[node]
        return node

    for a, b in edges:
        one, other = find(a), find(b)
        show(
            asks(a, b, one, other),
            draw(leader, (a, b)),
            at=["for a, b", "one, other"],
            groups=groups,
        )
        if one != other:
            leader[other] = one
            groups -= 1
            kept.append((a, b))  # hide
            show(
                f"Two leaders, so two groups. From now on `{one}` leads `{other}`{behind(leader, other)}. "
                f"One group fewer: {groups}.",
                draw(leader, joined=[a, b]),
                at=["leader[other]", "groups -= 1"],
                groups=groups,
            )
        if one == other:  # hide
            loops.append((a, b))  # hide
            show(
                f"The same leader, so `{a}` and `{b}` were connected before. This edge, in red, only "
                f"closes a loop. Still {groups} groups.",
                draw(leader),
                at="if one",
                groups=groups,
            )
    join_all.leader = leader  # hide
    return groups


def top(leader, node):
    while leader[node] != node:
        node = leader[node]
    return node


def asks(a, b, one, other):
    if (a, b) == (one, other):
        return f"The edge `{a}`-`{b}`. Both are their own leaders, so they are in two groups."
    return f"The edge `{a}`-`{b}`. The leader of `{a}` is `{one}` and the leader of `{b}` is `{other}`."


def behind(leader, other):
    """Those that `other` led before it got a leader of its own."""
    led = [f"`{node}`" for node, above in leader.items() if above == other]
    return f", and with it {' and '.join(led)}" if led else ""


def draw(leader, edge=None, joined=()):
    return g.draw(
        now=[edge, *edge] if edge else list(joined),
        done=kept,
        bad=loops,
        labels={node: top(leader, node) for node in places},
    )


groups = play(join_all, list(places), edges)
assert groups == 1 and loops == [("a", "d")] and len(kept) == len(places) - 1
show(
    f"One group: everything is connected. {len(places)} nodes need {len(places) - 1} edges for that, in "
    "green. The red one could be left out.",
    g.draw(done=[*places, *kept], bad=loops, labels={n: top(join_all.leader, n) for n in places}),
    groups=groups,
)
