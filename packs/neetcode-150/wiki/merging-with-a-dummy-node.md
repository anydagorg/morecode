+++
title = "Merging with a dummy node"
topics = ["Linked List"]
order = 3
problems = [
  "merge-two-sorted-lists",
  "add-two-numbers",
  "remove-nth-node-from-end-of-list",
  "merge-k-sorted-lists",
]
+++

To build a list, hang each new node behind the last one. For the first node there is no last one
yet, so start with a node that does not count: a **dummy**.

![Merging two sorted lists behind a dummy node](visuals/merge-lists.json)

## Why two fronts are enough

![Looking at every value that is left, beside looking at the two fronts](visuals/list-two-fronts.json)

Both lists are sorted, so the smallest value left is at one of the two fronts. Each step takes one
node for good: **O(n) time, O(1) space**.

## Use it when

- You build a list one node at a time, from other lists or from new values.
- The first node may change or go away. With a dummy before it, it is a node like any other.
- You have many sorted lists. A [heap](wiki:heap-scheduling) says which front is the smallest.

> **More detail.**
>
> When the nodes stay in one list and only turn around, see [Reversing](wiki:linked-list-reversing).

## Template

`merge_all` merges any number of lists. `add` builds a list from new values.

```python
from heapq import heapify, heappop, heappush


def merge_all(heads: list):
    """One sorted list from many."""
    fronts = [(node.val, i, node) for i, node in enumerate(heads) if node]
    heapify(fronts)
    dummy = tail = ListNode()
    while fronts:
        _, i, node = heappop(fronts)
        tail.next = node
        tail = node
        if node.next:
            heappush(fronts, (node.next.val, i, node.next))
    return dummy.next


def add(a, b):
    """The sum of two numbers, each a list of digits with the ones first."""
    dummy = tail = ListNode()
    carry = 0
    while a or b or carry:  # a last carry needs a node too
        total = carry
        if a:
            total, a = total + a.val, a.next
        if b:
            total, b = total + b.val, b.next
        carry, digit = divmod(total, 10)
        tail.next = ListNode(digit)
        tail = tail.next
    return dummy.next
```

The two lists of the animation:

```python example
def values(node) -> list:
    """The values of the list that starts at `node`."""
    return [node.val, *values(node.next)] if node else []


one = ListNode(1, ListNode(4))
other = ListNode(2, ListNode(3, ListNode(5, ListNode(6))))
values(merge_all([one, other]))  # [1, 2, 3, 4, 5, 6]
```

> **More detail.**
>
> The `i` beside each value breaks ties. Without it, Python would compare two nodes, and it can't. At
> the end `tail` needs no care here: the last node taken is the last of its own list.
>
> Merging k lists with n nodes in all takes O(n log k) time, as the heap holds at most k fronts.
>
> Merging them one after the other goes over the first nodes again and again, O(n × k). Merging them
> in pairs, and then the results in pairs, is O(n log k) too.

## Common mistakes

![The dummy node walking along, and tail walking while the dummy stays](visuals/list-dummy-walks.json)

- Returning `dummy`. The answer starts at `dummy.next`.
- Leaving out what remains when one list is empty. One link is enough, not a loop.
- Forgetting the last carry: 5 + 5 has two digits.
