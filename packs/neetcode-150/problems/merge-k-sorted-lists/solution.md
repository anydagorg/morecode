## Collect and sort

Gather every value, sort them and build a new linked list. It ignores that the inputs are already
sorted.

- Time: O(k + n log n), for `n` nodes in total
- Space: O(n)

## Merge in pairs

Merging two sorted lists takes time linear in their length. Merge the first with the second, the
third with the fourth and so on, then do the same with the results until one list is left. Each
node takes part in one merge per round, and there are about `log k` rounds.

```python
class Solution:
    def mergeKLists(self, lists: "list[ListNode | None]") -> "ListNode | None":
        def merge(a, b):
            dummy = tail = ListNode()
            while a and b:
                if a.val <= b.val:
                    tail.next, a = a, a.next
                else:
                    tail.next, b = b, b.next
                tail = tail.next
            tail.next = a or b
            return dummy.next

        while len(lists) > 1:
            pairs = [merge(a, b) for a, b in zip(lists[::2], lists[1::2])]
            if len(lists) % 2:
                pairs.append(lists[-1])
            lists = pairs
        return lists[0] if lists else None
```

- Time: O(k + n log k)
- Space: O(k) for the lists of heads

## Min-heap of heads

Keep the current head of every list in a heap. Take the smallest, append it to the answer and push
the node after it. The list's index in each entry settles ties, since nodes cannot be compared.

```python
from heapq import heapify, heappop, heappush


class Solution:
    def mergeKLists(self, lists: "list[ListNode | None]") -> "ListNode | None":
        heap = [(node.val, i, node) for i, node in enumerate(lists) if node]
        heapify(heap)
        dummy = tail = ListNode()
        while heap:
            _, i, node = heappop(heap)
            tail.next = node
            tail = node
            if node.next:
                heappush(heap, (node.next.val, i, node.next))
        return dummy.next
```

- Time: O(k + n log k)
- Space: O(k)
