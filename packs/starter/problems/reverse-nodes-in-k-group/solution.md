## Values in an array

Read the values, reverse each full slice of `k`, and write them back. It breaks the rule of not
changing values, and uses O(n) space.

- Time: O(n)
- Space: O(n)

## In-place group reversal

`group_prev` is the node just before the group. Find the group's `k`-th node; if there is none, the
rest stays. Reverse the group by pointing each node at the previous one, starting with `prev` set to
the node after the group so the reversed group is connected at once. The old first node becomes the
group's tail, which is the next `group_prev`.

```python
class Solution:
    def reverseKGroup(self, head: "ListNode | None", k: int) -> "ListNode | None":
        dummy = ListNode(0, head)
        group_prev = dummy
        while True:
            kth = group_prev
            for _ in range(k):
                kth = kth.next
                if kth is None:
                    return dummy.next
            group_next = kth.next
            prev, node = group_next, group_prev.next
            while node is not group_next:
                node.next, prev, node = prev, node, node.next
            first = group_prev.next
            group_prev.next = kth
            group_prev = first
```

- Time: O(n)
- Space: O(1)
