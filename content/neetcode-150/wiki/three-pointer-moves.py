"""A still drawing: the same row three times, with the ways two pointers move over it."""

from visuals import array, column, still

row = [""] * 6


def rows(title, *places):
    return column(*(array(row, **place) for place in places), title=title)


still(
    "From both ends, the pointers close in. Read and write start together, and the reader runs ahead. "
    "In the third, one place, in blue, is held while two pointers close in on the rest.",
    rows(
        "From both ends",
        *(dict(left=left, right=right) for left, right in [(0, 5), (1, 5), (1, 4)]),
    ),
    rows(
        "Read and write",
        *(dict(write=write, read=read) for write, read in [(1, 1), (1, 3), (2, 4)]),
    ),
    rows(
        "Fix one, move two",
        *(
            dict(left=left, right=right, open=i)
            for i, left, right in [(0, 1, 5), (0, 2, 5), (1, 2, 5)]
        ),
    ),
)
