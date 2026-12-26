"""A tree of categories and its bridge: a row for each category and each one under it."""

from visuals import column, graph, records, still

PARENT = {"Pens": "Writing", "Refills": "Writing", "Ink": "Refills"}
NODES = ["Writing", "Pens", "Refills", "Ink"]


def under(node):
    """The node and everything under it, each with how many steps down it is."""
    found = [(node, 0)]
    for child, parent in PARENT.items():
        if parent == node:
            found += [(below, steps + 1) for below, steps in under(child)]
    return found


BRIDGE = [(above, below, steps) for above in NODES for below, steps in under(above)]
assert len(BRIDGE) == 8 and ("Writing", "Ink", 2) in BRIDGE
assert [below for above, below, _ in BRIDGE if above == "Writing"] == ["Writing", "Pens", "Refills", "Ink"]

# Order 1042 sold pens for €30 (a product in Pens) and ink for €8 (in Ink); the pads are elsewhere.
SOLD = {"Pens": 30, "Ink": 8}
def revenue(group):
    return sum(SOLD.get(below, 0) for above, below, _ in BRIDGE if above == group)


assert revenue("Writing") == 38 and revenue("Refills") == 8
# With no group chosen, an ink sale is met once for each group above it, and once for itself.
assert len([above for above, below, _ in BRIDGE if below == "Ink"]) == 3

tree = graph({"Writing": (1, 0), "Pens": (0, 1), "Refills": (2, 1), "Ink": (2, 2)}, [(p, c) for c, p in PARENT.items()], directed=False)
still(
    "The bridge has a row for each category and each one under it, itself too: 8 rows for 4.",
    column(tree.draw(now="Writing"), title="The category tree", note="Products are in Pens and in Ink."),
    column(
        records(["above", "below", "steps"], BRIDGE, focus="above", now=[0, 1, 2, 3]),
        title="The bridge", note="Under Writing, order 1042 has €38: pens €30 and ink €8.",
    ),
)
