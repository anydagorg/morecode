A binary tree with distinct values was written down twice:

- `preorder` lists each node before its left subtree, and the left subtree before the right one;
- `inorder` lists the left subtree, then the node, then the right subtree.

Rebuild that tree from the two lists and return its root.

Trees are written below level by level, with `null` for a missing child.

## Examples

**Example 1**

```
Input: preorder = [5, 8, 2, 6, 4], inorder = [8, 5, 6, 2, 4]
Output: [5, 8, 2, null, null, 6, 4]
```

`5` comes first in `preorder`, so it is the root; `inorder` shows that only `8` is on its left.

**Example 2**

```
Input: preorder = [1, 2, 3], inorder = [3, 2, 1]
Output: [1, 2, null, 3]
```

Every node has only a left child.

**Example 3**

```
Input: preorder = [-7], inorder = [-7]
Output: [-7]
```

## Constraints

- `1 <= len(preorder) <= 3000`
- `len(inorder) == len(preorder)`
- `-3000 <= preorder[i], inorder[i] <= 3000`
- No value occurs twice in a list.
- `preorder` and `inorder` are the two traversals of one and the same binary tree.
