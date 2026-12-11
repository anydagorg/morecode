## Dictionary from Node to Copy

Make one new node for every original and remember which is which. A second walk then translates each
`next` and `random` through the dictionary, which also maps `None` to `None`.

```python
class Solution:
    def copyRandomList(self, head: "Node | None") -> "Node | None":
        copies = {None: None}
        node = head
        while node:
            copies[node] = Node(node.val)
            node = node.next
        node = head
        while node:
            copies[node].next = copies[node.next]
            copies[node].random = copies[node.random]
            node = node.next
        return copies[head]
```

- Time: O(n)
- Space: O(n) for the dictionary

## Weave the Copies into the List

The list itself can say where each copy is. Insert every copy right after its original, so that for
any original `x` the copy is `x.next`. Set the copies' `random` pointers while the lists are woven
together, then unpick them, putting the original back as it was.

```python
class Solution:
    def copyRandomList(self, head: "Node | None") -> "Node | None":
        node = head
        while node:
            node.next = Node(node.val, node.next)
            node = node.next.next

        node = head
        while node:
            if node.random:
                node.next.random = node.random.next
            node = node.next.next

        copy = head.next if head else None
        node = head
        while node:
            twin = node.next
            node.next = twin.next
            twin.next = node.next.next if node.next else None
            node = node.next
        return copy
```

- Time: O(n)
- Space: O(1) besides the copy
