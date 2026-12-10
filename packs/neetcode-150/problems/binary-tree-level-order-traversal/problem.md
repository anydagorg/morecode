Read a binary tree, given by `root`, one depth at a time. Return a list with one inner list per
depth, starting at the root: each inner list holds the values found at that depth, ordered from left
to right.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [7, 2, 9, 1, null, 8, 12]
Output: [[7], [2, 9], [1, 8, 12]]
```

The missing child of `2` leaves no gap in the third list.

**Example 2**

```
Input: root = [4, null, 5, null, 6]
Output: [[4], [5], [6]]
```

A chain has a single value on each level.

**Example 3**

```
Input: root = []
Output: []
```

## Constraints

- The tree has between `0` and `2000` nodes.
- `-1000 <= Node.val <= 1000`
