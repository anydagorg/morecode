"""A still drawing: the pairs of Course Schedule read the wrong way and the right way round."""

from visuals import array, column, graph, still

pairs = [(1, 0), (2, 1)]
places = {0: (0, 0), 1: (1, 0), 2: (2, 0)}


def order(edges):
    done = []
    while len(done) < len(places):
        done.append(
            next(n for n in places if n not in done and all(a in done for a, b in edges if b == n))
        )
    return done


turned, right = pairs, [(need, course) for course, need in pairs]
assert order(turned) == [2, 1, 0] and order(right) == [0, 1, 2]

still(
    "The pairs are `[1, 0]` and `[2, 1]`. In Course Schedule, `[a, b]` means that `b` comes first.",
    column(
        graph(places, turned, directed=True).draw(bad=turned),
        array(order(turned), bad=range(3)),
        title="Read as 1 before 0",
        note="2 comes before what it needs.",
    ),
    column(
        graph(places, right, directed=True).draw(done=right),
        array(order(right), done=range(3)),
        title="Read as 0 before 1",
        note="Each comes after what it needs.",
    ),
)
