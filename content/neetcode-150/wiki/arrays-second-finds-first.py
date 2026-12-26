"""A still drawing: whichever number of a pair comes second finds the first, so looking back is enough."""

from visuals import array, column, still

target = 8


def second(nums):
    """The first number whose partner is among those before it, and the place of that partner."""
    for i, x in enumerate(nums):
        if target - x in nums[:i]:
            return i, nums.index(target - x)


def draw(nums):
    now, partner = second(nums)
    return array(nums, now=now, done=partner, second=now)


one, other = [4, 9, 1, 5, 3, 6], [4, 9, 1, 3, 5, 6]
assert second(one) == second(other) == (4, 3)
assert (one[3], one[4]) == (5, 3) and (other[3], other[4]) == (3, 5)

still(
    f"`5 + 3 = {target}`. In either order, the second of the pair finds the first.",
    column(draw(one), title="5 comes first", note="`3` comes later and finds `5`."),
    column(draw(other), title="3 comes first", note="`5` comes later and finds `3`."),
)
