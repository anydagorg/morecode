In a binary tree, call a node **good** when nothing above it is larger: no node on the way down from
the root to it has a value greater than its own. Equal values do not spoil it, and the root is
always good.

Given the `root`, return how many good nodes the tree has.

## Examples

**Example 1**

```
Input: root = [5, 3, 8, 6, null, 7, 9]
Output: 4
```

The good nodes are the root 5, the 8, the 9, and the 6 under the 3. The 7 sits below the 8, so it
does not count.

**Example 2**

```
Input: root = [2, 2, null, 1, 4]
Output: 3
```

Both 2s and the 4 are good; the 1 is not.

**Example 3**

```
Input: root = [-7]
Output: 1
```

## Constraints

- The tree has between `1` and `10^5` nodes.
- `-10^4 <= Node.val <= 10^4`
