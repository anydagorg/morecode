`root` is the top node of a binary search tree: at every node, the values to its left are smaller
than its own and the values to its right are larger. You also get a number `k`. Imagine all the
values of the tree lined up from smallest to largest, and return the one in position `k`, where the
smallest is in position 1.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: root = [20, 10, 30, null, 15], k = 2
Output: 15
```

In order, the values are `10, 15, 20, 30`.

**Example 2**

```
Input: root = [8, 5, 11, 3, 7, null, null, 1], k = 4
Output: 7
```

The sorted values start `1, 3, 5, 7`.

**Example 3**

```
Input: root = [42], k = 1
Output: 42
```

## Constraints

- The tree has `n` nodes, with `1 <= k <= n <= 10^4`.
- `0 <= Node.val <= 10^4`
- The tree is a binary search tree, so all values are different.
