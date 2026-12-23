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

## Why the first match is the nearest

![The first leaf met depth-first, and the first one met level by level](visuals/trees-nearest-first.json)

Nearer nodes always come before deeper ones, so you can stop at the first match. Every node is
visited once at most: **O(n) time**. The space is the widest row.

> **More detail.**
>
> This walk is also called **breadth-first search**.
>
> In a full tree the widest row is the last one, with about half of all the nodes.

## Use it when

- The question says "level", "row" or "depth by depth".
- It asks what is "seen from the side".
- You want the nearest something, such as the leaf closest to the root.

> **More detail.**
>
> When a node's answer needs the answers of its children, go [depth-first](wiki:trees-depth-first).
>
> For the fewest steps in a graph, do the same walk with a set of visited nodes: see
> [Fewest steps](wiki:fewest-steps).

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

## Common mistakes

![The view from the right side, by right children only and by the last node of each row](visuals/trees-right-side-view.json)

`4` and `5` are in the left half of the tree, and are seen all the same.

- Forgetting that the root may be `None`. The queue must then start empty.
- Adding children without asking whether they are there.
- `queue.pop(0)` on a list moves every other item: O(n) each time. Use a
  [deque](wiki:python-for-interviews#collections) and `popleft()`.
