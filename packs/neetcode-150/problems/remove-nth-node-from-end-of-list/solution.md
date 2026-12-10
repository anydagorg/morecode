## Two passes

Count the nodes, then walk again to the node just before the one to remove. A dummy node in front
of the head means removing the head needs no special case.

```python
class Solution:
    def removeNthFromEnd(self, head: "ListNode | None", n: int) -> "ListNode | None":
        size = 0
        node = head
        while node:
            size += 1
            node = node.next
        dummy = before = ListNode(0, head)
        for _ in range(size - n):
            before = before.next
        before.next = before.next.next
        return dummy.next
```

- Time: O(size)
- Space: O(1)

## Two pointers, one pass

Start `ahead` `n` nodes past the head and `before` on the dummy node, then move both one step at a
time. The gap between them never changes, so when `ahead` falls off the end, `before.next` is the
`n`th node from the back.

```python
class Solution:
    def removeNthFromEnd(self, head: "ListNode | None", n: int) -> "ListNode | None":
        dummy = ListNode(0, head)
        before, ahead = dummy, head
        for _ in range(n):
            ahead = ahead.next
        while ahead:
            before, ahead = before.next, ahead.next
        before.next = before.next.next
        return dummy.next
```

- Time: O(size)
- Space: O(1)
