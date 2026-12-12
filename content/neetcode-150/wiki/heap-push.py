"""A still drawing: a value that joins a heap climbs to its place."""

from heapq import heapify, heappush

from visuals import column, still, tree

heap, new = [3, 5, 4, 9, 6], 2
after = [*heap]
heapify(after)
assert after == heap
heappush(after, new)

at, states = len(heap), [([*heap, new], len(heap))]
while at and states[-1][0][(at - 1) // 2] > new:
    parent = (at - 1) // 2
    values = [*states[-1][0]]
    values[at], values[parent] = values[parent], values[at]
    at = parent
    states.append((values, at))
assert states[-1] == (after, 0) and len(states) == 3


def drawn(state, title):
    values, at = state
    t = tree(values)
    parent = values[(at - 1) // 2] if at else None
    return column(
        t.draw(now=new if at else None, open=parent, done=None if at else new), title=title
    )


still(
    f"No parent in a heap is larger than its children. The new {new} joins at the end. While its "
    "parent, in blue, is larger, the two swap. It takes at most one swap for each row, and now the "
    "smallest is on top, in green.",
    drawn(states[0], f"Add {new} at the end"),
    drawn(states[1], "Swap with 4"),
    drawn(states[2], "Swap with 3"),
)
