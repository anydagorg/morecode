In a binary tree, call a **path** any chain of nodes in which each one is joined to the next by a
parent-child link, and no node is used twice. A path may go up and then down again, it does not have
to touch the root or a leaf, and a single node counts as one.

Given `root`, return the largest total of node values that any path with at least one node can have.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [4, 7, -5]
Output: 11
```

The best path is `7 → 4`; adding `-5` would only lower the total.

**Example 2**

```
Input: root = [-6, 5, 14, null, null, 9, 3]
Output: 26
```

The path `9 → 14 → 3` stays below the root.

**Example 3**

```
Input: root = [-8, -2, -11]
Output: -2
```

All values are negative, so the answer is the single largest one.

## Constraints

- The tree has between `1` and `3 * 10^4` nodes.
- `-1000 <= Node.val <= 1000`
