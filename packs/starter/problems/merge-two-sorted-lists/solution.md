## Collect and sort

Gather every value, sort them and build a new list.

- Time: O((n + m) log(n + m))
- Space: O(n + m)

## Splicing with a dummy node

Keep a `tail` that ends the merged list so far. Attach whichever current node is smaller, then
advance. A dummy node before the head means the first attachment is no different from the others.

```python
class Solution:
    def mergeTwoLists(
        self, list1: "ListNode | None", list2: "ListNode | None"
    ) -> "ListNode | None":
        dummy = tail = ListNode()
        while list1 and list2:
            if list1.val < list2.val:
                tail.next, list1 = list1, list1.next
            else:
                tail.next, list2 = list2, list2.next
            tail = tail.next
        tail.next = list1 or list2
        return dummy.next
```

- Time: O(n + m)
- Space: O(1)

A recursive version is also short, but its stack grows with the lists.
