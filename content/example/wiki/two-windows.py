"""A still drawing: the same row three times, with a window of fixed and of changing width."""

from visuals import array, column, still


def rows(title, *windows):
    return column(*(array([""] * 8, window) for window in windows), title=title)


width = 3
grown = [(0, 2), (0, 4), (2, 4)]
still(
    "A fixed window keeps its width and moves one step at a time. A variable window grows until the "
    "rule breaks, then shrinks until it holds.",
    rows("Fixed window", *((first, first + width - 1) for first in range(3))),
    rows("Variable window", *grown),
)
