"""A still drawing: two pointers in a loop, at the same speed and with one twice as fast."""

from visuals import column, linked, lists, still

head = linked([3, 4, 5, 6, 7])  # the loop of `find-the-loop`
nodes = list(lists(head))
nodes[-1].next = head
drawing = lists(head)


def gap(slow, fast):
    """How many steps `fast` is behind `slow`."""
    count = 0
    while fast is not slow:
        fast, count = fast.next, count + 1
    return count


def turns(speed):
    slow, fast = nodes[1], nodes[4]
    pictures, gaps = [], []
    for _ in range(3):
        met = slow if slow is fast else None
        pictures.append(drawing.draw(done=met, slow=slow, fast=fast))
        gaps.append(gap(slow, fast))
        slow = slow.next
        for _ in range(speed):
            fast = fast.next
    return pictures, gaps


same, stays = turns(1)
twice, shrinks = turns(2)
assert stays == [2, 2, 2] and shrinks == [2, 1, 0]

still(
    "Both are in the loop, and `fast` is 2 steps behind `slow`. Each row is one turn later.",
    column(*same, title="Both take one step", note="Always 2 behind. They never meet."),
    column(*twice, title="Fast takes two steps", note="2 behind, then 1, then they meet."),
)
