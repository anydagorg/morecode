`root` is the top node of a binary tree. Mirror the whole tree: at every node, the left child and
the right child change places. Return the root of the mirrored tree.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [5, 3, 8, 1, 4]
Output: [5, 8, 3, null, null, 4, 1]
```

`3` and `8` swap under the root, and `1` and `4` swap under `3`.

**Example 2**

```
Input: root = [1, 2]
Output: [1, null, 2]
```

A lone left child becomes a right child.

**Example 3**

```
Input: root = []
Output: []
```

## Constraints

- The tree has between `0` and `100` nodes.
- `-100 <= Node.val <= 100`
