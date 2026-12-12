## List of nodes

Put the nodes in a list, then link them by moving one index in from the front and another from the
back. The last node linked must end the list.

```python
class Solution:
    def reorderList(self, head: "ListNode | None") -> None:
        nodes = []
        while head:
            nodes.append(head)
            head = head.next
        i, j = 0, len(nodes) - 1
        while i < j:
            nodes[i].next = nodes[j]
            i += 1
            if i == j:
                break
            nodes[j].next = nodes[i]
            j -= 1
        nodes[i].next = None
```

- Time: O(n)
- Space: O(n)

## Reverse the second half and merge

A slow pointer moving one step while a fast one moves two stops at the end of the first half. Cut
the list there and reverse the second half, which is never longer than the first.

Then alternate: one node from the first half, one from the reversed second half, until the second
runs out.

```python
class Solution:
    def reorderList(self, head: "ListNode | None") -> None:
        slow, fast = head, head.next
        while fast and fast.next:
            slow, fast = slow.next, fast.next.next

        second, slow.next = slow.next, None
        prev = None
        while second:
            second.next, prev, second = prev, second, second.next

        first, second = head, prev
        while second:
            after_first, after_second = first.next, second.next
            first.next, second.next = second, after_first
            first, second = after_first, after_second
```

- Time: O(n)
- Space: O(1)
