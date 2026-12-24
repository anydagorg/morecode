+++
title = "Depth-first"
topics = ["Trees"]
order = 1
problems = [
  "maximum-depth-of-binary-tree",
  "invert-binary-tree",
  "same-tree",
  "diameter-of-binary-tree",
  "balanced-binary-tree",
  "subtree-of-another-tree",
  "count-good-nodes-in-binary-tree",
  "binary-tree-maximum-path-sum",
]
+++

Solve it for the two children, then combine. Each node waits until its children have answered.

![Measuring the height of a tree, from the leaves up](visuals/tree-height.json)

## Why two answers are enough

![Two trees that differ far down and give the root the same two answers](visuals/trees-two-answers.json)

Trust the calls. When you write the function, take for granted that it is right for the two smaller
trees, and only write how to combine their answers.

Every node answers once: **O(n) time**. The waiting calls use O(h) space for height h: O(log n) in a
balanced tree, O(n) in a chain.

## The example in code

```python example
def height(node) -> int:
    """How many nodes there are on the longest way down."""
    if not node:
        return 0
    return 1 + max(height(node.left), height(node.right))


root = TreeNode(3, TreeNode(9), TreeNode(20, TreeNode(15), TreeNode(7)))
height(root)  # 3
```

## Up or down?

Decide which way the information travels before you write the function.

![Heights go up from the children, and limits go down from the parents](visuals/up-and-down.json)

## Use it when

- A node's answer depends on its subtrees, such as a height or a sum.
- It depends on the path from the root: limits, the largest value so far.
- You have to say whether two trees are equal.

> **More detail.**
>
> For rows, or the nearest something, go [level by level](wiki:trees-level-by-level) instead.

## Template

`longest_path` gets its answers from below. `count_good` hands a value down.

```python
def longest_path(root) -> int:
    """Up: the most edges on a path between two nodes."""
    best = 0

    def height(node) -> int:
        nonlocal best
        if not node:
            return 0
        left, right = height(node.left), height(node.right)
        best = max(best, left + right)  # record: the path that turns here
        return 1 + max(left, right)  # return: what the parent can go on with

    height(root)
    return best


def count_good(node, largest=float("-inf")) -> int:
    """Down: how many nodes have no larger value above them."""
    if not node:
        return 0
    good = node.val >= largest
    largest = max(largest, node.val)
    return good + count_good(node.left, largest) + count_good(node.right, largest)
```

In `longest_path`, the answer of a node and what its parent needs are two different things. A path
can turn at a node only once, so a parent can go on with one side only, the taller one.

## Common mistakes

![A chain in which height is called again at every node, beside a single pass](visuals/trees-height-again.json)

Calling `height` inside another walk is O(n²) in a chain. Return both facts from one pass.

- Mixing up what it **returns** (the best path that ends here) and **records** (the best that turns here).
- Treating 0 as missing: test `if node`, not `if node.val`.
- Comparing two trees by values only. Where one has a child and the other has none, they differ.
