"""A still drawing: with an even number of nodes, `fast` itself runs past the end."""

from visuals import column, linked, lists, still

head = linked([1, 2, 3, 4, "None"])  # the last one stands for the end
drawing = lists(head)
end = list(drawing)[-1]

slow = fast = head
while fast is not end and fast.next is not end:
    slow, fast = slow.next, fast.next.next
assert fast is end and slow.val == 3, "a step of two went past `4`"

still(
    "`fast` took its second step of two, from `3` past `4`. Now the loop asks whether to go on.",
    column(
        drawing.draw(bad=end, slow=slow, fast=fast),
        title="while fast.next",
        note="`None` has no `next`: an error.",
    ),
    column(
        drawing.draw(done=slow, slow=slow, fast=fast),
        title="while fast and fast.next",
        note="It stops, with `slow` in the middle.",
    ),
)
