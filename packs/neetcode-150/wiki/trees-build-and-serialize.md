+++
title = "Build and serialize"
topics = ["Trees"]
order = 4
problems = [
  "construct-binary-tree-from-preorder-and-inorder-traversal",
  "serialize-and-deserialize-binary-tree",
]
+++

Build the root first, then its two sides in the same way. The only hard question is which values
belong to the left side and which to the right.

![Building a tree from its preorder and in-order lists](visuals/tree-build.json)

## Why it takes two lists

![Two trees with the same preorder list and different in-order lists](visuals/trees-where-left-ends.json)

**Preorder** lists the root, then the left side, then the right side. **In order** lists the left
side, the root, the right side. Together they show where each side ends.

Each side is again a smaller tree with its own two lists, so the same step works all the way down:
**O(n) time and space**.

> **More detail.**
>
> Find the root, the first of the preorder list, in the in-order list. If two values are before it
> there, the next two of the preorder list are its left side.
>
> Building from two lists stays O(n) only with a dictionary of places. From text and to text is O(n)
> time and space too.

## The example in code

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

## Use it when

- You get two walks of one tree and have to give back the tree.
- You store or send a tree.
- You compare whole trees as text.

> **More detail.**
>
> One walk is not enough when it leaves out the missing children: `1 2` does not say whether 2 is the
> left or the right child. Two walks are enough when one of them is the in-order one and all values
> are different.
>
> To read a tree that is already built, see [Depth-first](wiki:trees-depth-first).

## Template

To *serialize* a tree is to write it as text from which it can be built again. One list is enough
when it also says where there is **no** child. With these gaps written down, the reader always knows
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

`read` takes the words in the same order as `write` wrote them. That is the whole trick.

## Common mistakes

![The next value given to the right side, and to the left side](visuals/trees-right-side-first.json)

- `inorder.index(...)` or new lists for each part: O(n) at each node, O(n²) in a chain.
- Nothing between the values: `12` is not `1` and `2`. Negative numbers need the space too.
