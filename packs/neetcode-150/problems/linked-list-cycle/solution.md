## Hash Set

Walk the list and keep the nodes already visited. A node seen twice means the links loop.

```python
class Solution:
    def hasCycle(self, head: "ListNode | None") -> bool:
        seen = set()
        while head:
            if head in seen:
                return True
            seen.add(head)
            head = head.next
        return False
```

- Time: O(n)
- Space: O(n)

## Fast and Slow Pointers

Move one pointer by a node and another by two. If the list ends, the fast one finds the end. If it
loops, both end up inside the loop, where the gap between them changes by one at every step, so they
land on the same node.

```python
class Solution:
    def hasCycle(self, head: "ListNode | None") -> bool:
        slow = fast = head
        while fast and fast.next:
            slow = slow.next
            fast = fast.next.next
            if slow is fast:
                return True
        return False
```

- Time: O(n)
- Space: O(1)
