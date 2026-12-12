"""The graph: breadth-first search, so the first visit is by the shortest way."""

from collections import deque

from visuals import graph, play, show

friends = {"A": "BC", "B": "AD", "C": "ADE", "D": "BCF", "E": "CF", "F": "DE"}
places = {"A": (0, 1), "B": (1, 0), "C": (1, 2), "D": (2, 1), "E": (2, 3), "F": (3, 2)}
g = graph(places, sorted({tuple(sorted((a, b))) for a in friends for b in friends[a]}))
came = {}


def steps(graph, start):
    far = {start: 0}
    queue = deque([start])
    show(
        f"Start at `{start}`, 0 steps away, and put it in the queue.",
        draw(far, queue),
        **waits(queue),
    )
    while queue:
        node = queue.popleft()
        new = []  # hide
        for other in graph[node]:
            if other not in far:
                far[other] = far[node] + 1
                queue.append(other)
                new.append(other)  # hide
                came[other] = node  # hide
        say = news(new, far[node] + 1)  # hide
        show(f"Take `{node}` from the queue. {say}", draw(far, queue, node), **waits(queue))
    return far


def news(new, away):
    if not new:
        return "Nothing next to it is new."
    names = " and ".join(f"`{other}`" for other in new)
    return f"{names} {'are' if len(new) > 1 else 'is'} new, {away} away."


def draw(far, queue, node=None):
    """A node is finished once it has left the queue. The edges are those first used."""
    return g.draw(
        now=node,
        open=[*queue, *((came[n], n) for n in queue if n in came)],
        done=[
            *(n for n in far if n not in queue and n != node),
            *((came[n], n) for n in far if n not in queue and n in came),
        ],
        labels={n: f"{far[n]}" for n in far},
    )


def waits(queue):
    return {"queue": " ".join(queue) or "empty"}


far = play(steps, friends, "A")
show(
    f"The queue is empty, so every distance is known. `F` is {far['F']} steps from `A`.",
    draw(far, []),
    **waits([]),
)
