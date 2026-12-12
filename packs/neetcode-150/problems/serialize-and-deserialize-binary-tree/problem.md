A binary tree has to be stored as text and rebuilt later. Write the class `Codec`:

- `serialize(root)` turns the tree into a string.
- `deserialize(data)` turns a string made by `serialize` back into the tree, and returns its root.

The rebuilt tree must have the same shape and the same values. The two methods run on separate
instances, so everything needed to rebuild the tree must be in the string. The format of the string
is your choice.

A tree is written below level by level, with `null` for a missing child; `[]` is the empty tree
(`None`).

## Examples

**Example 1**

```
Input: root = [8, 3, 10, null, 6, null, 14]
Output: [8, 3, 10, null, 6, null, 14]
```

What `deserialize(serialize(root))` gives back.

**Example 2**

```
Input: root = []
Output: []
```

**Example 3**

```
Input: root = [-5, -5, null, -5]
Output: [-5, -5, null, -5]
```

Equal values are still different nodes, and the shape tells them apart.

## Constraints

- The tree has between `0` and `10^4` nodes.
- `-1000 <= Node.val <= 1000`
