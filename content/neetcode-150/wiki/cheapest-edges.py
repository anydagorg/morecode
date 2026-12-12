"""The graph: edges from the cheapest to the dearest, each kept when it joins two groups."""

from visuals import graph, play, show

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
kept, refused = [], []


def connect(nodes, edges):
    group = {node: {node} for node in nodes}
    total = 0
    show(
        "Connect all five at the lowest cost. Go through the edges from the cheapest to the dearest. "
        "Each node starts as a group of its own.",
        draw(),
        at=["group =", "total ="],
        **facts(group, total),
    )
    for cost, a, b in sorted(edges):
        show(
            asks(cost, a, b),
            draw((a, b)),
            at="for cost",
            **facts(group, total),
        )
        if b in group[a]:
            refused.append((a, b))  # hide
            show(
                f"`{a}` and `{b}` are in one group already, so this edge would only close a loop. Leave "
                "it out, in red.",
                draw(),
                at=["if b in", "continue"],
                **facts(group, total),
            )
            continue
        total += cost
        kept.append((a, b))  # hide
        joined = group[a] | group[b]
        for node in joined:
            group[node] = joined
        show(
            f"It joins two groups, so keep it, in green. The total is {total}.",
            draw(),
            at=["total += cost", "joined =", "group[node] ="],
            **facts(group, total),
        )
        if len(joined) == len(nodes):
            return total


def asks(cost, a, b):
    if not kept:
        return f"The cheapest edge of all is `{a}`-`{b}`, for {cost}."
    return f"The next one is `{a}`-`{b}`, for {cost}."


def draw(edge=None):
    return g.draw(now=[edge, *edge] if edge else None, done=kept, bad=refused, labels=costs)


def facts(group, total):
    groups = sorted({"".join(sorted(members)) for members in group.values()})
    return {"groups": " ".join(groups), "total": total}


total = play(connect, list(places), [(cost, a, b) for (a, b), cost in costs.items()])
assert total == 9 and refused == [("a", "c")] and len(kept) == len(places) - 1
show(
    f"All five are connected for {total}, with {len(kept)} edges. The last two edges, for 6 and 7, are "
    "not even looked at.",
    g.draw(done=[*places, *kept], bad=refused, labels=costs),
    total=total,
)
