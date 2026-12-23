+++
title = "Trees"
topics = ["Trees"]
overview = "One root, two children each"
problems = [
  "maximum-depth-of-binary-tree",
  "invert-binary-tree",
  "same-tree",
  "diameter-of-binary-tree",
  "balanced-binary-tree",
  "subtree-of-another-tree",
  "lowest-common-ancestor-of-a-binary-search-tree",
  "binary-tree-level-order-traversal",
  "binary-tree-right-side-view",
  "count-good-nodes-in-binary-tree",
  "validate-binary-search-tree",
  "kth-smallest-element-in-a-bst",
  "construct-binary-tree-from-preorder-and-inorder-traversal",
  "binary-tree-maximum-path-sum",
  "serialize-and-deserialize-binary-tree",
]
+++

A tree is a root with up to two children, and each child is the root of a smaller tree. So most tree
problems are solved by asking the same question about the two smaller trees.

## What does your problem ask?

![The part of a tree that three kinds of problem ask about](visuals/trees-which-walk.json)

- Something that depends on what is below a node, or on the path above it:
  [Depth-first](wiki:trees-depth-first)
- Something about rows, or the nearest node of some kind:
  [Level by level](wiki:trees-level-by-level)
- Something about a tree whose values are in order: [Binary search trees](wiki:binary-search-trees)
- A tree made from lists or text, or text made from a tree:
  [Build and serialize](wiki:trees-build-and-serialize)

## Three ways to walk

![One tree walked depth-first, level by level and in order](visuals/three-walks.json)

Every walk visits each node once: **O(n) time**. They differ in space. Depth-first keeps one path,
so the height of the tree. Level by level keeps one row, so the width.

## In the code

`TreeNode(val, left, right)` is already defined for your solution. A missing child is `None`, and so
is an empty tree.

- Ask `if not node` first. A root can be `None` too.
- Write `if node`, not `if node.val`: a node with the value 0 is still a node.
- You don't need the set of visited nodes that a [graph](wiki:graphs) does.

> **More detail.**
>
> The set is not needed because a tree has no loops, and only one way to each node.

Two of the three walks. Only the place of `node.val` differs:

```python example
def depth_first(node) -> list:
    """The node, then its left side, then its right side."""
    if not node:
        return []
    left, right = depth_first(node.left), depth_first(node.right)
    return [node.val, *left, *right]


def left_to_right(node) -> list:
    """In order: the left side, the node, the right side."""
    if not node:
        return []
    left, right = left_to_right(node.left), left_to_right(node.right)
    return [*left, node.val, *right]


left = TreeNode(2, TreeNode(3), TreeNode(4))
right = TreeNode(5, TreeNode(6), TreeNode(7))
root = TreeNode(1, left, right)

depth_first(root)  # [1, 2, 3, 4, 5, 6, 7]
left_to_right(root)  # [3, 2, 4, 1, 6, 5, 7]
```
