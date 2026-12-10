Given the root of a binary tree, decide whether it is a valid binary search tree. That means, for
every node: all values in its left subtree are strictly smaller than its own, all values in its
right subtree are strictly larger, and both subtrees are themselves binary search trees.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [8, 4, 12, 2, 6]
Output: true
```

**Example 2**

```
Input: root = [8, 4, 12, null, null, 7, 15]
Output: false
```

The `7` sits in the right subtree of `8` but is smaller than it.

**Example 3**

```
Input: root = [3, 3]
Output: false
```

Equal values are not allowed.

## Constraints

- The tree has between `1` and `10^4` nodes.
- `-2^31 <= Node.val <= 2^31 - 1`
