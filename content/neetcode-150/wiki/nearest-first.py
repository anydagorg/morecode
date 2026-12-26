"""The graph: the cheapest node that waits is settled, then the ways through it are tried."""

from heapq import heappop, heappush
from math import inf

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
roads = {
    node: [(b if node == a else a, cost) for (a, b), cost in costs.items() if node in (a, b)]
    for node in places
}
came, settled = {}, []


def cheapest(start, roads):
    best = {start: 0}
    heap = [(0, start)]
    show(
        "What does it cost to get from `a` to each node? The number beside a node is its cost so far, and "
        "only `a` has one: 0. What waits in the heap is marked.",
        draw(best, heap),
        at=["best =", "heap ="],
        **facts(heap),
    )
    while heap:
        cost, node = heappop(heap)
        if cost > best[node]:
            show(
                f"Out comes `{node}` with {cost}. That is an old entry: `{node}` was settled with "
                f"{best[node]}. Throw it away.",
                draw(best, heap),
                at=["cost, node =", "if cost >", "continue"],
                **facts(heap),
            )
            continue
        show(
            comes_out(node, cost),
            draw(best, heap, node),
            at="cost, node =",
            **facts(heap),
        )
        news = []  # hide
        for other, step in roads[node]:
            new = cost + step
            old = best.get(other)  # hide
            if new < best.get(other, inf):
                best[other] = new
                heappush(heap, (new, other))
                came[other] = node  # hide
            if other not in settled:  # hide
                news.append((other, step, old, new))  # hide
        if news:  # hide
            show(
                " ".join(tells(cost, *one) for one in news),
                draw(best, heap, node, [other for other, *_ in news]),
                at=["new = cost", *(["best[other] =", "heappush"] if improved(news) else [])],
                **facts(heap),
            )
        settled.append(node)  # hide
    return best


def comes_out(node, cost):
    if not settled:
        return f"`{node}` comes out, with {cost}. Now try the roads from it."
    if len(settled) == 1:
        return (
            f"`{node}` is the cheapest that waits, so {cost} is final. Any other way to it goes through "
            "something that waits, and costs as much already."
        )
    return f"`{node}` is the cheapest that waits now, so {cost} is final."


def improved(news):
    return any(old is None or new < old for _, _, old, new in news)


def tells(cost, other, step, old, new):
    way = f"`{other}`: {cost} + {step} = {new}"
    if old is None:
        return f"{way}, the first way there."
    if new < old:
        return f"{way}, better than {old}."
    return f"{way}, worse than {old}, so leave it."


def draw(best, heap, node=None, beside=()):
    ways = [(came[n], n) for n in came if n in settled or n == node]
    return g.draw(
        open=[n for n in best if n not in settled and n != node],
        now=[*([node] if node else []), *((node, other) for other in beside)],
        done=[*settled, *ways],
        labels=costs | best,
    )


def facts(heap):
    return {"heap": " ".join(f"{node}:{cost}" for cost, node in sorted(heap)) or "empty"}


best = play(cheapest, "a", roads)
assert best == {"a": 0, "b": 2, "c": 3, "d": 7, "e": 8}
path = ["e"]
while path[-1] != "a":
    path.append(came[path[-1]])
path.reverse()
assert path == ["a", "c", "d", "e"]
show(
    f"`e` costs {best['e']}, by `c` and `d`, in green. The first way found to `e` cost 9. It did not "
    "count, because a cost is final only when its node comes out of the heap.",
    g.draw(done=[*path, *zip(path, path[1:])], labels=costs | best),
)
