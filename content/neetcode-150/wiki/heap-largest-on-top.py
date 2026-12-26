"""A still drawing: `pop` takes the top, so the smallest has to be there."""

from heapq import heappush

from visuals import column, still, tree

kept, new = [5, 8, 4], 9


def heap(sign):
    """The heap once all four are in, with the smallest on top, or the largest for -1."""
    items = []
    for x in [*kept, new]:
        heappush(items, sign * x)
    return [sign * x for x in items]


largest, smallest = heap(-1), heap(1)
assert largest[0] == 9 == max(kept + [new])
assert smallest[0] == 4 == min(kept + [new])

still(
    f"Keep the three largest. `{new}` came in, so one of the four has to go, and `pop` takes the top.",
    column(
        tree(largest).draw(bad=[largest[0]]),
        title="The largest on top",
        note=f"`pop` takes `{largest[0]}`, the best one.",
    ),
    column(
        tree(smallest).draw(done=[smallest[0]]),
        title="The smallest on top",
        note=f"`pop` takes `{smallest[0]}`, the weakest.",
    ),
)
