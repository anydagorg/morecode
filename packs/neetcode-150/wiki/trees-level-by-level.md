+++
title = "Level by level"
topics = ["Trees"]
order = 2
problems = [
  "maximum-depth-of-binary-tree",
  "binary-tree-level-order-traversal",
  "binary-tree-right-side-view",
]
+++

Visit the tree row by row with a queue: take a node from the front, add its children at the back.
When a row starts, the queue holds exactly that row, so its length says how many to take.

![Collecting the rows of a tree with a queue](visuals/tree-levels.json)

This is also called breadth-first search. Nearer nodes always come before deeper ones, so the first
match you meet is the nearest to the root.

## Use it when

- The question says "level", "row", "depth by depth" or "seen from the side".
- You want the nearest something, such as the leaf closest to the root. Stop at the first one.

When a node's answer needs the answers of its children, go [depth-first](wiki:trees-depth-first).
For the fewest steps in a graph, do the same walk with a set of visited nodes: see
[Fewest steps](wiki:fewest-steps).

## Template

The animation counts the queue. This version keeps each row in a list of its own, so there is
nothing to count.

```python
def rows(root):
    """Each row of the tree, from the top, as a list of nodes."""
    row = [root] if root else []
    while row:
        yield row
        row = [child for node in row for child in (node.left, node.right) if child]
```

The tree of the animation:

```python example
left = TreeNode(2, None, TreeNode(4, TreeNode(5)))
root = TreeNode(1, left, TreeNode(3))

[[node.val for node in row] for row in rows(root)]
# [[1], [2, 3], [4], [5]]

[row[-1].val for row in rows(root)]  # [1, 3, 4, 5]: seen from the right
```

Most questions are then one line about a row: all its values, its last node, its largest value, or
how many rows there are.

## Cost

**O(n) time**, every node once. Space is the widest row. In a full tree that is the last one, with
about half of all the nodes.

## Common mistakes

- Forgetting that the root may be `None`. The queue must then start empty.
- Adding children without asking whether they are there.
- Following only right children to find the view from the right. In the animation, `4` and `5` are
  in the left half and are seen all the same.
- `queue.pop(0)` on a list. It moves every other item, so it is O(n) each time. Use a
  [deque](wiki:python-for-interviews#collections) and `popleft()`.
