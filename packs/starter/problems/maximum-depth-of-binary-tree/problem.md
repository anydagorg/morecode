Given the root of a binary tree, return its maximum depth: the number of nodes on the longest path
from the root down to a leaf. An empty tree has depth `0`.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [3, 9, 20, null, null, 15, 7]
Output: 3
```

The longest paths run `3 → 20 → 15` and `3 → 20 → 7`.

**Example 2**

```
Input: root = [1, null, 2]
Output: 2
```

**Example 3**

```
Input: root = []
Output: 0
```

## Constraints

- The tree has between `0` and `10^4` nodes.
- `-100 <= Node.val <= 100`
