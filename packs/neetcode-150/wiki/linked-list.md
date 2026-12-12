+++
title = "Linked list"
topics = ["Linked List"]
overview = "Each node points to the next"
problems = [
  "reverse-linked-list",
  "merge-two-sorted-lists",
  "linked-list-cycle",
  "add-two-numbers",
  "remove-nth-node-from-end-of-list",
  "reorder-list",
  "copy-list-with-random-pointer",
  "find-the-duplicate-number",
  "lru-cache",
  "merge-k-sorted-lists",
  "reverse-nodes-in-k-group",
]
+++

A chain of nodes, each knowing only the next one. The work is re-pointing `next` without losing the
rest of the chain. In MoreCode, `ListNode(val, next)` is already defined for your solution.

## Signals

- The input is a `ListNode`: reverse, merge, split or reorder it in place.
- You need the middle, the k-th node from the end, or to detect a loop, in one pass and O(1) space.
- A list of indices where `nums[i]` says where to go next is a linked list too.

## Template

```python
def reverse(head):
    previous = None
    while head:
        head.next, previous, head = previous, head, head.next
    return previous


def middle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    return slow  # the second of the two middles when the length is even


def merge(a, b):
    dummy = tail = ListNode(0)
    while a and b:
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        tail = tail.next
    tail.next = a or b
    return dummy.next
```

A **dummy node** before the head removes the special case for changing the head. For the k-th node
from the end, start one pointer k steps ahead of another.

**Loops:** if `slow` and `fast` meet, there is a cycle. Moving one of them back to the start and
stepping both once at a time makes them meet where the cycle begins.

## Cost

**O(n) time, O(1) space.** Merging k lists of n nodes in total is O(n log k), with a
[heap](wiki:heap-priority-queue) or by merging in pairs.

## Common mistakes

- Overwriting `next` before saving it.
- Losing the head: return `dummy.next`, not the node you started walking with.
- Leaving the old `next` on the last node after splitting, which makes a cycle.
- Not testing the empty list, one node and two nodes.
