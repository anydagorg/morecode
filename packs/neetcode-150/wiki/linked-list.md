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

Each node knows only the next one. Nodes never move: you change which one a node points to, and
must not lose the rest of the list while you do it.

## What does your problem ask?

![A list turned around, two pointers at different speeds, and two lists made into one](visuals/list-which-move.json)

- A list, or a part of it, turned around: [Reversing](wiki:linked-list-reversing)
- The middle, a place counted from the end, or a loop: [Fast and slow](wiki:linked-list-fast-and-slow)
- One list made from several, or a first node that can change:
  [Merging with a dummy node](wiki:merging-with-a-dummy-node)

## In the code

- Before you write to `node.next`, keep the node it points to, if you still need it.
- Ask `while node` when you use the node, `while node and node.next` when you use the one after.
- Try it by hand with no node, with one, and with two. Most mistakes show there.

Here two lists become one, and only two links change:

```python example
def values(node) -> list:
    """The values of the list that starts at `node`."""
    found = []
    while node:
        found.append(node.val)
        node = node.next
    return found


a = ListNode(1, ListNode(4))
b = ListNode(2, ListNode(3))
rest = a.next  # keep the 4, or nothing leads to it any more
a.next = b  # 1 → 2
b.next.next = rest  # 3 → 4

values(a)  # [1, 2, 3, 4]
```

A walk is **O(n) time**. Changing links needs no copy, so it is **O(1) space**.

> **More detail.**
>
> `ListNode(val, next)` is already defined for your solution. The last node's `next` is `None`, and
> an empty list is `None` too.

## With a dictionary beside it

You can't jump to a node in the middle, you have to walk: O(n). A dictionary that leads to the nodes
makes it O(1).

> **More detail.**
>
> *LRU Cache*: the dictionary finds a key's node, and the list keeps the keys in the order they were
> used. With a link to the node before it as well, a node comes out of the middle by joining its two
> neighbours. Then it goes back in at the end.
>
> *Copy List With Random Pointer*: first copy each node, and keep old node → new node. On a second
> walk, every link can be looked up, even one to a node further on.
