"""Adding at the end of a list touches one place; adding at the front moves every item."""

from visuals import array, column, still

before = [3, 1, 4]
at_end, at_front = before.copy(), before.copy()
at_end.append(9)
at_front.insert(0, 9)
assert at_end == [3, 1, 4, 9] and at_front == [9, 3, 1, 4]

still(
    "`9` is added. The other three keep their places, or each has to move one on.",
    column(
        array([*before, ""]),
        array(at_end, done=3),
        title="a.append(9)",
        note="One step, however long the list is.",
    ),
    column(
        array([*before, ""]),
        array(at_front, done=0, bad=[1, 2, 3]),
        title="a.insert(0, 9)",
        note="A step for each item: O(n).",
    ),
)
