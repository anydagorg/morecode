You are given the `root` of a binary tree. A path joins two of its nodes by following parent-child
links without visiting any node twice, and its length is the number of links it uses.

The *diameter* of the tree is the length of its longest path. Return it. The longest path does not
have to go through the root.

## Examples

**Example 1**

```
Input: root = [7, 3, 9, 1, 4]
Output: 3
```

The path 1, 3, 7, 9 uses three links, and so does 4, 3, 7, 9.

**Example 2**

```
Input: root = [1, 2, null, 3, 4, 5, null, null, 6]
Output: 4
```

The longest path runs 5, 3, 2, 4, 6. It stays below the root.

**Example 3**

```
Input: root = [8]
Output: 0
```

A single node has no links.

## Constraints

- The tree has between `1` and `10^4` nodes.
- `-100 <= Node.val <= 100`
