You are given the root of a binary search tree and two of its nodes, `p` and `q`. Return the lowest
node of the tree that has both of them below it, where a node counts as being below itself. That
node is their *lowest common ancestor*: when `p` sits above `q`, the answer is `p`.

In a binary search tree, every value in a node's left subtree is smaller than the node's value, and
every value in its right subtree is larger.

`p` and `q` are nodes of the tree, not just numbers, and you return a node of the tree. Below, a
tree is written level by level with `null` for a missing child, and a node by its value.

## Examples

**Example 1**

```
Input: root = [20, 10, 30, 5, 15, 25, 35], p = 5, q = 15
Output: 10
```

`5` and `15` are the two children of `10`.

**Example 2**

```
Input: root = [20, 10, 30, 5, 15, 25, 35], p = 15, q = 25
Output: 20
```

They lie on different sides of the root.

**Example 3**

```
Input: root = [20, 10, 30, 5, 15, 25, 35], p = 30, q = 25
Output: 30
```

`25` is a child of `30`, so `30` is above both.

## Constraints

- The tree has between `2` and `10^5` nodes.
- `-10^9 <= Node.val <= 10^9`
- All values are distinct.
- `p` and `q` are different nodes of the tree.
