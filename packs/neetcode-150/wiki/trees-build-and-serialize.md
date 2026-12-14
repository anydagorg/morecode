+++
title = "Build and serialize"
topics = ["Trees"]
order = 4
problems = [
  "construct-binary-tree-from-preorder-and-inorder-traversal",
  "serialize-and-deserialize-binary-tree",
]
+++

Build the root first, then its two sides in the same way. The only hard question is which values belong to the left side and which to the right.

## From two lists

**Preorder** lists the root, then the left side, then the right side. **In order** lists the left
side, the root, the right side. Together they show where each side ends.

![Where the left side of the root is in each of the two lists](visuals/tree-split.json)

Each side is again a smaller tree with its own two lists, so the same step works all the way down.

![Building a tree from its preorder and in-order lists](visuals/tree-build.json)

`place` says where a root is in the second list, and so where its two sides end:

```python example
def build(preorder: list[int], inorder: list[int]):
    """The tree with these two lists. No value comes twice."""
    place = {value: i for i, value in enumerate(inorder)}
    roots = iter(preorder)

    def part(first: int, last: int):
        """The tree of the values at these places of `inorder`."""
        if first > last:
            return None
        value = next(roots)
        middle = place[value]
        left = part(first, middle - 1)  # takes its roots first
        right = part(middle + 1, last)
        return TreeNode(value, left, right)

    return part(0, len(inorder) - 1)


root = build([3, 9, 4, 20, 15, 7], [4, 9, 3, 15, 20, 7])
root.val, root.left.val, root.right.val  # (3, 9, 20)
```

## From text

To *serialize* a tree is to write it as text from which it can be built again. One list is enough
when it also says where there is **no** child. With the gaps written down, the reader always knows
when a side is complete.

```python
def to_text(root) -> str:
    words = []

    def write(node):
        if not node:
            words.append("#")  # no child here
            return
        words.append(str(node.val))
        write(node.left)
        write(node.right)

    write(root)
    return " ".join(words)


def from_text(text: str):
    words = iter(text.split())

    def read():
        word = next(words)
        if word == "#":
            return None
        return TreeNode(int(word), read(), read())  # the left side is read first

    return read()
```

A root of 1 with the children 2 and 3, as text and back again:

```python example
to_text(TreeNode(1, TreeNode(2), TreeNode(3)))  # "1 2 # # 3 # #"
to_text(from_text("1 2 # # 3 # #"))  # "1 2 # # 3 # #"
```

`read` takes the words in the
same order as `write` wrote them. That is the whole trick.

## Use it when

- You get two walks of one tree and have to give back the tree.
- You store or send a tree, or compare whole trees as text.

One walk without the gaps is not enough: `1 2` does not say whether 2 is the left or the right
child. Two walks are enough when one of them is the in-order one and all values are different. To
read a tree that is already built, see [Depth-first](wiki:trees-depth-first).

## Cost

**O(n) time and space** for both. Building from two lists stays O(n) only with a dictionary of
places.

## Common mistakes

- Searching for the root with `inorder.index(...)` or cutting new lists for each part. Both are O(n)
  at each node, O(n²) in a chain.
- Building the right side first. The next value in the preorder list belongs to the left side.
- Writing the values with nothing between them: `12` is not `1` and `2`. Negative numbers need the
  space too.
