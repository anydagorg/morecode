"""A still drawing: a pair leaves every column as odd or as even as it was."""

from visuals import column, still, table

WIDTH = 3
nums, alone = [6, 5, 6], 5


def bits(x):
    return [x >> i & 1 for i in reversed(range(WIDTH))]


def counted(kept):
    """The numbers of `kept`, how many ones each column has, and the XOR."""
    ones = [sum(column) for column in zip(*(bits(x) for x in nums if x in kept), strict=True)]
    result = [n % 2 for n in ones]
    assert result == bits(alone)
    return ones, table(
        [*(bits(x) if x in kept else [None] * WIDTH for x in nums), ones, result],
        [*(x if x in kept else " " for x in nums), "sum", "^"],
        [2**i for i in reversed(range(WIDTH))],
        done=[(len(nums) + 1, i) for i in range(WIDTH)],
    )


ones, both = counted({5, 6})
fewer, without = counted({5})
assert all(a - b in (0, 2) for a, b in zip(ones, fewer, strict=True))

still(
    "A pair adds two ones to a column, or none. So odd stays odd, and even stays even.",
    column(both, title="With both 6s", note="Odd sum: 1. Even sum: 0."),
    column(without, title="Without them", note="Smaller sums, the same result: 5."),
)
