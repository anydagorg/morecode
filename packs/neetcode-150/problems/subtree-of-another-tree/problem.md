Two binary trees are given by their roots, `root` and `subRoot`. Decide whether `subRoot` appears
inside `root`: is there a node of `root` which, taken together with **everything** below it, is an
exact copy of `subRoot` in both shape and values? The whole of `root` counts as one such choice.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [8, 3, 10, 1, 6], subRoot = [3, 1, 6]
Output: true
```

The node `3` and its two children match.

**Example 2**

```
Input: root = [8, 3, 10, 1, 6, null, null, 0], subRoot = [3, 1, 6]
Output: false
```

Below the `3` of `root` there is an extra node `0`, so that subtree is not a copy.

**Example 3**

```
Input: root = [12], subRoot = [2]
Output: false
```

## Constraints

- `root` has between `1` and `2000` nodes.
- `subRoot` has between `1` and `1000` nodes.
- `-10^4 <= Node.val <= 10^4` in both trees.
