"""The graph: a task is taken when nothing that comes before it is left."""

from visuals import graph, play, show

places = {"a": (0, 0), "b": (0, 2), "c": (1, 1), "d": (2, 0), "e": (2, 2), "f": (3, 1)}
edges = [("a", "c"), ("b", "c"), ("b", "e"), ("c", "d"), ("d", "f"), ("e", "f")]
g = graph(places, edges, directed=True)


def in_order(nodes, edges):
    after = {node: [] for node in nodes}
    waits = {node: 0 for node in nodes}
    for first, then in edges:
        after[first].append(then)
        waits[then] += 1
    order = [n for n in nodes if waits[n] == 0]
    show(
        "An arrow goes from what comes first. The number says how many arrows still come in. `a` and `b` "
        "wait for nothing, so they are ready, marked.",
        draw(order, 0, waits),
        at=["waits[then] += 1", "order = ["],
        **facts(order, 0),
    )
    done = 0  # hide
    for node in order:  # grows as we go
        ready = []  # hide
        for then in after[node]:
            waits[then] -= 1
            if waits[then] == 0:
                order.append(then)
                ready.append(then)  # hide
        done += 1  # hide
        show(
            takes(node, after[node], ready, waits),
            draw(order, done, waits, node),
            at=[
                "for node in order",
                *(["waits[then] -= 1"] if after[node] else []),
                *(["order.append"] if ready else []),
            ],
            **facts(order, done),
        )
    return order


def takes(node, after, ready, waits):
    if not after:
        return f"Take `{node}`. Nothing comes after it."
    many = len(after) > 1
    say = f"Take `{node}`. Its arrow{'s' if many else ''} no longer count{'' if many else 's'}."
    if len(ready) == 2:
        return f"{say} `{ready[0]}` and `{ready[1]}` wait for nothing now, so they are ready."
    (then,) = after
    if ready:
        return f"{say} `{then}` waits for nothing now, so it is ready."
    return f"{say} `{then}` still waits for {waits[then]} other."


def draw(order, done, waits, node=None):
    """What is taken is green, with the arrows that no longer count; what is ready is marked."""
    taken = order[:done]
    gone = [(a, b) for a, b in edges if a in taken]
    return g.draw(
        open=order[done:],
        done=[*(n for n in taken if n != node), *gone],
        now=node,
        labels={n: waits[n] for n in places},
    )


def facts(order, done):
    return {"order": " ".join(order[:done]) or "none", "ready": " ".join(order[done:]) or "none"}


order = play(in_order, list(places), edges)
place = {node: i for i, node in enumerate(order)}
assert len(order) == len(places) and all(place[a] < place[b] for a, b in edges)
show(
    f"The order is {', '.join(order[:-1])} and {order[-1]}: every arrow goes forward in it. If some tasks "
    "waited for each other in a circle, none of them would reach 0 and the order would be too short.",
    g.draw(done=[*order, *edges]),
    order=" ".join(order),
)
