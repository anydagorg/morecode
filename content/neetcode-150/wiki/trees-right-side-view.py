"""A still drawing: what is seen from the right side, by right children only and by rows."""

from visuals import column, still, tree

t = tree([1, 2, 3, None, 4, None, None, 5])

followed, node = [], t.root
while node:
    followed.append(node)
    node = node.right

seen, row = [], [t.root]
while row:
    seen.append(row[-1])
    row = [child for node in row for child in (node.left, node.right) if child]

missed = [node for node in seen if node not in followed]
assert [node.val for node in missed] == [4, 5]

still(
    "Which nodes do you see from the right side?",
    column(
        t.draw(done=followed, bad=missed),
        title="Only right children",
        note="Stops at `3` and misses `4` and `5`.",
    ),
    column(
        t.draw(done=seen),
        title="The last node of each row",
        note=f"Sees {', '.join(f'`{node.val}`' for node in seen[:-1])} and `{seen[-1].val}`.",
    ),
)
