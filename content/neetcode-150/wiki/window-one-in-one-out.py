"""A still drawing: what is looked at when each block is added up again, and when it slides."""

from visuals import array, column, still

nums, k = [4, -1, 2, 6, -3, 5, 1], 5
starts = range(len(nums) - k + 1)


def again(first):
    """A block that is added up in full: every number of it is looked at."""
    block = range(first, first + k)
    return array(nums, (block[0], block[-1]), now=block)


def slide(first):
    """The same block, from the one before it: one number came in and one went out."""
    old, new = first - 1, first + k - 1
    return array(nums, (first, new), now=[old, new])


sums = [sum(nums[first : first + k]) for first in starts]
assert sums[1] == sums[0] - nums[0] + nums[k], "sliding gives the same sum"

still(
    "The sum of every block of five. The marked numbers are the ones you look at.",
    column(
        *(again(first) for first in starts),
        title="Every block added up",
        note="Five numbers for each block.",
    ),
    column(
        again(0),
        *(slide(first) for first in starts[1:]),
        title="One in, one out",
        note=f"Then two for each: `{sums[0]} - {nums[0]} + {nums[k]} = {sums[1]}`.",
    ),
)
