"""A still drawing: the most frequent numbers without sorting, by a box for each count."""

from collections import Counter

from visuals import array, column, row, still

nums, k = [7, 3, 7, 5, 3, 7], 2
counts = Counter(nums)
boxes = [""] * (len(nums) + 1)
for x, count in counts.items():
    assert not boxes[count]
    boxes[count] = x
top = [x for x in reversed(boxes) if x != ""][:k]
assert top == [x for x, _ in counts.most_common(k)]
still(
    f"The {k} most frequent numbers. Count each one, then put it in the box of its count. Read the "
    f"boxes from the end: {top[0]}, then {top[1]}, in green.",
    column(
        array(nums),
        row(list(counts.values()), "times", "number", names=list(counts)),
        title="1. Count",
    ),
    column(
        row(boxes, "number", "times", done=[boxes.index(x) for x in top]),
        title="2. Place by count",
    ),
)
