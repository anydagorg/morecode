## Preorder with Markers

Write the node, then its left subtree, then its right one, with `N` for every missing child. Reading
the entries back in the same order rebuilds the tree: each call consumes exactly its own subtree.

```python
class Codec:
    def serialize(self, root: "TreeNode | None") -> str:
        entries = []

        def write(node):
            if node is None:
                entries.append("N")
                return
            entries.append(str(node.val))
            write(node.left)
            write(node.right)

        write(root)
        return ",".join(entries)

    def deserialize(self, data: str) -> "TreeNode | None":
        entries = iter(data.split(","))

        def read():
            entry = next(entries)
            if entry == "N":
                return None
            node = TreeNode(int(entry))
            node.left = read()
            node.right = read()
            return node

        return read()
```

- Time: O(n)
- Space: O(n)

## Level by Level

A queue writes the tree level by level, and the same queue order tells the reader which node each
next pair of entries belongs to. It uses no recursion, so a very deep tree is no trouble.

```python
class Codec:
    def serialize(self, root: "TreeNode | None") -> str:
        entries, queue = [], deque([root])
        while queue:
            node = queue.popleft()
            if node is None:
                entries.append("N")
                continue
            entries.append(str(node.val))
            queue.append(node.left)
            queue.append(node.right)
        return ",".join(entries)

    def deserialize(self, data: str) -> "TreeNode | None":
        entries = iter(data.split(","))

        def read():
            entry = next(entries)
            return None if entry == "N" else TreeNode(int(entry))

        root = read()
        queue = deque([root] if root else [])
        while queue:
            node = queue.popleft()
            node.left = read()
            node.right = read()
            queue.extend(child for child in (node.left, node.right) if child)
        return root
```

- Time: O(n)
- Space: O(n)
