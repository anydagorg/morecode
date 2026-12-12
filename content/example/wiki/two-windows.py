"""A still drawing: the same row three times, with a window of fixed and of changing width."""

from visuals import array, column, still


def rows(*windows):
    return column(*(array([""] * 8, window) for window in windows))


width = 3
grown = [(0, 2), (0, 4), (2, 4)]
still(
    "Left, a fixed window: the same width, one step at a time. Right, a variable window: it grows "
    "until the rule breaks, then shrinks until it holds.",
    rows(*((first, first + width - 1) for first in range(3))),
    rows(*grown),
)
