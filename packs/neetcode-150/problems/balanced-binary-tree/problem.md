Call a binary tree *height-balanced* when, at **every** one of its nodes, the left subtree and the
right subtree differ in height by one at most. The height of an empty subtree is zero.

Given the `root` of a tree, return `True` if the tree is height-balanced and `False` otherwise.

## Examples

**Example 1**

```
Input: root = [5, 3, 8, 1, null, 6, 9]
Output: true
```

**Example 2**

```
Input: root = [1, 2, 3, 4, null, null, null, 5]
Output: false
```

The node with value 2 has a left subtree of height 2 and nothing on its right.

**Example 3**

```
Input: root = []
Output: true
```

An empty tree counts as balanced.

## Constraints

- The tree has between `0` and `5000` nodes.
- `-10^4 <= Node.val <= 10^4`
