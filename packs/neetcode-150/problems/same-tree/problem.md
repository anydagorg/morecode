You get the roots `p` and `q` of two binary trees. Return `True` when the two trees are exact
copies of one another, meaning they have nodes in the same places holding equal values, and `False`
otherwise.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: p = [4, 2, 9, null, 3], q = [4, 2, 9, null, 3]
Output: true
```

Every position matches.

**Example 2**

```
Input: p = [6, 5], q = [6, null, 5]
Output: false
```

The same values, but `5` is a left child in one tree and a right child in the other.

**Example 3**

```
Input: p = [1, 8, 3], q = [1, 3, 8]
Output: false
```

The shapes agree but the children hold different values.

## Constraints

- Each tree has between `0` and `100` nodes.
- `-10^4 <= Node.val <= 10^4`
