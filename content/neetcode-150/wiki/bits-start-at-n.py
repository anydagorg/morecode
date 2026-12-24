"""A still drawing: the number that is missing, with and without `n` among the places."""

from functools import reduce
from operator import xor

from visuals import array, column, still

nums = [3, 0, 1]
n = len(nums)


def left(places):
    """What has no partner: the indices in the numbers and in the places."""
    return (
        [i for i, x in enumerate(nums) if x not in places],
        [i for i, x in enumerate(places) if x not in nums],
    )


short, full = list(range(n)), list(range(n + 1))
assert left(short) == ([0], [2]) and reduce(xor, nums + short) == 3 ^ 2 == 1
assert left(full) == ([], [2]) and reduce(xor, nums + full) == 2

still(
    "The numbers are on top, the places to pair them with below. The marked ones have no partner.",
    column(
        array(nums, bad=left(short)[0]),
        array(short, bad=left(short)[1]),
        title="Start at 0",
        note="Two are left, and `3 ^ 2` is 1.",
    ),
    column(
        array(nums),
        array(full, done=left(full)[1]),
        title="Start at n, which is 3",
        note="Only 2 is left: the missing number.",
    ),
)
