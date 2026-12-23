"""A still drawing: a link is turned, with the next node kept and without."""

from visuals import column, linked, lists, still

head = linked([1, 2, 3, 4])
drawing = lists(head)
one, two, three, four = drawing
one.next = None
two.next = one  # the moment after `curr.next = prev`


def reached(*names):
    """The values that some name still leads to."""
    found = set()
    for node in names:
        while node:
            found.add(node.val)
            node = node.next
    return found


assert reached(one, two) == {1, 2}, "without `nxt`, 3 and 4 are lost"
assert reached(one, two, three) == {1, 2, 3, 4}

still(
    "`2` was just pointed back at `1`. That cut its link to `3`.",
    column(
        drawing.draw(bad=[three, four], prev=one, curr=two),
        title="Turned at once",
        note="Nothing leads to `3` any more.",
    ),
    column(
        drawing.draw(open=three, prev=one, curr=two, nxt=three),
        title="Next node kept first",
        note="`nxt` leads to the rest.",
    ),
)
