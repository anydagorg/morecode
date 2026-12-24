+++
title = "Reversing"
topics = ["Linked List"]
order = 1
problems = ["reverse-linked-list", "reorder-list", "reverse-nodes-in-k-group"]
+++

Walk along the list, and point each node back at the one before it. Three names are enough: the node
before, the node you are at, and the one after.

![Turning a list of four nodes around, one link at a time](visuals/reverse-list.json)

## Why one walk is enough

![A new walk from the front for each node, beside one walk that turns every link](visuals/list-one-walk-back.json)

Links lead only forward, and a node does not know who points to it. So you carry `prev` with you, and
turn each link once: **O(n) time, O(1) space**.

## Use it when

- The list, or a part of it, has to be turned around.
- You need the nodes from the **last** to the first.
- You take one from the front and one from the back in turn, as in *Reorder List*.

> **More detail.**
>
> For *Reorder List*, cut the list in the [middle](wiki:linked-list-fast-and-slow), reverse the second
> half, and take from the two fronts.
>
> If you only need the values backwards, put them in a Python list. It takes O(n) space, but is
> harder to get wrong.
>
> Reversing with recursion also works, but every node waits for the next one: O(n) space.

## Template

`reverse` is the animation in one line. It can also stop before a node, and then joins the part it
turned to that node. `reverse_groups` uses this to turn every `k` nodes.

```python
def reverse(head, stop=None):
    """Turn around the nodes before `stop`, and give the new first one."""
    prev = stop  # what the old first node will point to
    while head is not stop:
        head.next, prev, head = prev, head, head.next
    return prev


def reverse_groups(head, k: int):
    """Turn around every `k` nodes. A shorter group at the end stays as it is."""
    dummy = before = ListNode(0, head)
    while True:
        stop = before.next
        for _ in range(k):
            if not stop:
                return dummy.next
            stop = stop.next
        first = before.next  # it will be the last of its group
        before.next = reverse(first, stop)
        before = first
```

The four nodes of the animation, and the same turned around in groups of three:

```python example
def values(node) -> list:
    """The values of the list that starts at `node`."""
    return [node.val, *values(node.next)] if node else []


def four():
    return ListNode(1, ListNode(2, ListNode(3, ListNode(4))))


values(reverse(four()))  # [4, 3, 2, 1]
values(reverse_groups(four(), 3))  # [3, 2, 1, 4]
```

> **More detail.**
>
> Python reads all of the right side before it writes anything. That is why the line in `reverse`
> needs no `nxt`. On the left, `head` must come last: what stands before it still means the old node.
>
> In `reverse_groups`, `before` is the last node of the part that is done. A
> [dummy node](wiki:merging-with-a-dummy-node) plays that role for the first group.

## Common mistakes

![A link turned at once, and a link turned after the next node was kept](visuals/list-rest-lost.json)

- Returning `head`. It ran past the end and is `None`. The new first node is `prev`.
- Leaving the old first node pointing forward. Two nodes then make a loop, and a walk never ends.
- Reversing a group before knowing that it is full.
