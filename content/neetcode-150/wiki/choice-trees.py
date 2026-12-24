"""A still drawing: the choices behind every subset and behind every order of three items."""

from itertools import combinations, permutations

from visuals import Drawing, column, still

items = "123"


def grown(choices):
    """The tree of partial answers, as the (column, row) of each; `choices` says what may follow."""
    places, edges, leaves = {}, [], [0]

    def place(chosen):
        below = [place(chosen + item) for item in choices(chosen)]
        if below:
            x = sum(below) / len(below)
        else:
            x, leaves[0] = leaves[0], leaves[0] + 1
        places[chosen] = (x, len(chosen))
        edges.extend((name(chosen), name(chosen + item)) for item in choices(chosen))
        return x

    place("")
    nodes = [
        {"id": name(chosen), "text": chosen or "–", "x": x, "y": y} for chosen, (x, y) in places.items()
    ]
    return list(places), Drawing(nodes, edges, directed=False)


def name(chosen):
    return f"n{chosen}"


def later(chosen):
    return [item for item in items if not chosen or item > chosen[-1]]


def unused(chosen):
    return [item for item in items if item not in chosen]


subsets, subset_tree = grown(later)
orders, order_tree = grown(unused)
full = [node for node in orders if len(node) == len(items)]
assert set(subsets) == {
    "".join(some) for n in range(4) for some in combinations(items, n)
}
assert set(full) == {"".join(order) for order in permutations(items)}
assert "12" in subsets and "21" not in subsets
still(
    "Each line down is one choice, and the answers are green.",
    column(
        subset_tree.draw(done=list(map(name, subsets))),
        title="Subsets of 1, 2, 3",
        note=f"Only later items follow: `12`, not `21`. All {len(subsets)} nodes are answers.",
    ),
    column(
        order_tree.draw(done=list(map(name, full))),
        title="Orders of 1, 2, 3",
        note=f"Any item that is left follows. Only the {len(full)} full ones are answers.",
    ),
)
