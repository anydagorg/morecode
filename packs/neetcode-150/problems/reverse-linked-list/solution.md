## Recursion

Reverse everything after `head`. The node that followed `head` is then the tail of that reversed
part, so hang `head` behind it.

```python
class Solution:
    def reverseList(self, head: "ListNode | None") -> "ListNode | None":
        if head is None or head.next is None:
            return head
        new_head = self.reverseList(head.next)
        head.next.next = head
        head.next = None
        return new_head
```

- Time: O(n)
- Space: O(n) for the recursion stack

## Iteration

Walk the list once, pointing each node back at the one before it. The line that does it reads all
three values on the right before assigning any, so the rest of the list is not lost.

```python
class Solution:
    def reverseList(self, head: "ListNode | None") -> "ListNode | None":
        prev = None
        while head:
            head.next, prev, head = prev, head, head.next
        return prev
```

- Time: O(n)
- Space: O(1)
