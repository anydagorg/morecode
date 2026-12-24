"""A still drawing: the dummy node itself walks along, or `tail` does and the dummy stays."""

from visuals import ListNode, column, linked, lists, still

a, b = linked([1, 4]), linked([2, 3])
start = tail = ListNode()
while a and b:
    if a.val <= b.val:
        tail.next, a = a, a.next
    else:
        tail.next, b = b, b.next
    tail = tail.next
tail.next = a or b

drawing = lists(start)
nodes = list(drawing)
assert [node.val for node in nodes] == [0, 1, 2, 3, 4]
assert tail.val == 3 and tail.next.val == 4, "a walking dummy would give only the 4"
assert start.next.val == 1

still(
    "`1 4` and `2 3` are merged behind the `0`. The answer is `dummy.next`.",
    column(
        drawing.draw(bad=nodes[1:4], dummy=tail),
        title="dummy walked along",
        note="`dummy.next` is `4`. The rest is lost.",
    ),
    column(
        drawing.draw(done=nodes[1:], dummy=start, tail=tail),
        title="tail walked, dummy stayed",
        note="`dummy.next` is `1`, the first node.",
    ),
)
