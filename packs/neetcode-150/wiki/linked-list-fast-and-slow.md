+++
title = "Fast and slow"
topics = ["Linked List"]
order = 2
problems = [
  "linked-list-cycle",
  "happy-number",
  "remove-nth-node-from-end-of-list",
  "reorder-list",
  "find-the-duplicate-number",
]
+++

Two pointers walk the same list, one ahead of the other. From the distance between them you learn
something that one pointer alone could not know.

![Finding where a loop begins, with one pointer twice as fast as the other](visuals/find-the-loop.json)

## The example in code

```python example
def loop_start(head):
    """The node where the loop begins, or None if there is no loop."""
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:  # they can only meet in a loop
            slow = head
            while slow is not fast:  # now both take one step
                slow, fast = slow.next, fast.next
            return slow
    return None


nodes = [ListNode(x) for x in range(1, 8)]
for node, after in zip(nodes, nodes[1:]):
    node.next = after
nodes[6].next = nodes[2]  # 7 leads back to 3

loop_start(nodes[0]).val  # 3
```

## Use it when

- **A loop?** One goes twice as fast. If the list ends, it gets to the end. If not, it comes round
  and meets the slow one.
- **The middle?** When the fast one is at the end, the slow one has gone half the way.
- **The k-th from the end?** Give one a lead of `k` nodes, and then walk both at the same speed.

It does not have to be a list. It is enough that each thing leads to exactly one next thing:

- In *Happy Number*, each number leads to the next. Either it reaches 1, or it goes round.
- In *Find the Duplicate Number*, read `nums[i]` as a link from place `i` to place `nums[i]`. A
  number that is there twice has two links to it, so the loop begins there. Start at place 0, which
  no number leads to.

A `set` of what you have visited finds a loop too, and is easier to write. It takes O(n) space.

## Template

The animation has the loop. Here are the other two.

```python
def second_half(head):
    """Cut the list in the middle, and give its second half."""
    slow, fast = head, head.next
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
    second, slow.next = slow.next, None  # the cut
    return second


def remove_from_end(head, k: int):
    """Take out the `k`-th node from the end."""
    dummy = ListNode(0, head)
    ahead = behind = dummy
    for _ in range(k):
        ahead = ahead.next
    while ahead.next:
        ahead, behind = ahead.next, behind.next
    behind.next = behind.next.next
    return dummy.next
```

With an even number of nodes there are two middles. `fast = head.next` stops `slow` at the first,
the place to cut. `fast = head` stops it at the second.

To take a node out, you need the one **before** it. The dummy node makes sure there is one, even for
the first.

## Cost

**O(n) time, O(1) space.** In a loop the distance shrinks by one at each step, so they meet before
the slow one has gone round once.

## Common mistakes

- Asking only `while fast.next`. After a step of two, `fast` itself may be `None`.
- Comparing values, `slow.val == fast.val`. Two nodes can hold the same one. Use `is`.
- Not cutting. If the first half still leads into the second, joining them again makes a loop.
- Thinking that the place where they meet is where the loop begins. In the animation they meet at
  `6`, and it begins at `3`.
