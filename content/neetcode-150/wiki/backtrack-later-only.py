"""A still drawing: every pair of three items, when any item may follow and when only later ones may."""

from itertools import combinations

from visuals import column, graph, still

items = "123"
places = {"–": (2.5, 0), "1": (0.5, 1), "2": (2.5, 1), "3": (4.5, 1)}
places |= {"12": (0, 2), "13": (1, 2), "21": (2, 2), "23": (3, 2), "31": (4, 2), "32": (5, 2)}


def pairs(may_follow):
    """The tree down to the pairs, and which of them are new and which are there already."""
    found = [a + b for a in items for b in items if may_follow(a, b)]
    nodes = {n: at for n, at in places.items() if len(n) == 1 or n in found}
    edges = [("–" if len(n) == 1 else n[0], n) for n in nodes if n != "–"]
    new = [p for i, p in enumerate(found) if set(p) not in map(set, found[:i])]
    again = [p for p in found if p not in new]
    ids = {n: "none" if n == "–" else n for n in nodes}
    drawing = graph({ids[n]: at for n, at in nodes.items()}, [(ids[a], ids[b]) for a, b in edges])
    for node in drawing.nodes:
        node["text"] = "–" if node["id"] == "none" else node["id"]
    return new, again, drawing.draw(done=new, bad=again)


every, twice, any_tree = pairs(lambda a, b: a != b)
once, none, later_tree = pairs(lambda a, b: a < b)
assert every == once == ["".join(pair) for pair in combinations(items, 2)]
assert twice == ["21", "31", "32"] and none == []

still(
    "All pairs from `1`, `2` and `3`. The red ones are pairs you already have.",
    column(any_tree, title="Any other item may follow", note="Every pair comes twice."),
    column(later_tree, title="Only later items may follow", note="Every pair comes once."),
)
