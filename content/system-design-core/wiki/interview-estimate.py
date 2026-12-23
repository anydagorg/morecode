"""Trending topics: the count of topics decides between one heap and many."""

from visuals import at, column, graph, scene, still

COUNTS = [[12, 25, 19], [14, 31, 22], [17, 28, 40]]
assert all(top == min(top, *under) for top, *under in COUNTS)


def heaps(counts):
    places, edges = {}, []
    for i, (top, a, b) in enumerate(counts):
        x = i * 2.5
        places |= {top: (x + 0.5, 0), a: (x, 1), b: (x + 1, 1)}
        edges += [(top, a), (top, b)]
    return graph(places, edges).draw(now=[top for top, *_ in counts])


def plan(topics, xs, width):
    s = scene(wide=(width, 226))
    s.part("n", "none", at(width / 2, 26), name=topics, note="topics", big=True)
    for i, x in enumerate(xs):
        s.part(f"s{i}", "server", at(x, 146, 0.9), name=f"Shard {i + 1}" if len(xs) > 1 else "1 instance")
        start = width / 2 + (i - (len(xs) - 1) / 2) * 16
        way = [(start, 56), (start, 80), (x, 80), (x, 108)] if x != start else [(x, 56), (x, 108)]
        s.wire(f"w{i}", "n", f"s{i}", points=way)
    return s.draw()


still(
    "Trending topics. One estimate decides which of these you draw.",
    column(plan("100", [160], 320), heaps(COUNTS[:1]), title="It fits", note="One min-heap on one instance is enough."),
    column(plan("100M", [43, 160, 277], 320), heaps(COUNTS), title="It does not fit", note="The work is sharded: each shard has its own min-heap."),
)
