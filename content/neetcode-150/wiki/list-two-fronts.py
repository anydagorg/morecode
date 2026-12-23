"""A still drawing: to find the smallest value, all of them are looked at, or two fronts."""

from visuals import column, linked, lists, still

a, b = linked([1, 4]), linked([2, 3, 5, 6])
drawing = lists(a, b, columns=[[0, 3], [1, 2, 4, 5]])
nodes = list(drawing)
assert len(nodes) == 6
assert min(a.val, b.val) == min(node.val for node in nodes), "the smallest is at a front"
assert all(node.next is None or node.val < node.next.val for node in nodes), "both are sorted"

still(
    "Which node comes first in the answer? The marked ones are looked at.",
    column(drawing.draw(now=nodes), title="Look at all of them", note="6 values for one node."),
    column(drawing.draw(now=[a, b]), title="Look at the two fronts", note="2 values. The rest is larger."),
)
