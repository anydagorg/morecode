"""A still drawing: there is one cut, so one side of the middle is always in order."""

from visuals import array, column, still


def cut_at(place):
    """The same list cut at `place`, the side in order framed, and the two numbers at the drop."""
    nums = whole[place:] + whole[:place]
    middle = (len(nums) - 1) // 2
    drop = next(i for i in range(len(nums) - 1) if nums[i] > nums[i + 1])
    before = nums[0] <= nums[middle]
    side = (0, middle) if before else (middle, len(nums) - 1)
    part = nums[side[0] : side[1] + 1]
    assert part == sorted(part) and before == (drop >= middle)
    return nums, middle, array(nums, side, bad=[drop, drop + 1], first=0, middle=middle)


whole = [1, 2, 4, 5, 6, 8, 9]
after, m, cut_after = cut_at(2)
before, n, cut_before = cut_at(5)
assert (after[0], after[m], before[0], before[n]) == (4, 8, 8, 2)

still(
    "Red is the cut. It is on one side of the middle, so the other side, in the frame, is in order.",
    column(
        cut_after,
        title="Cut after the middle",
        note="`4 <= 8`: in order up to the middle.",
    ),
    column(
        cut_before,
        title="Cut before the middle",
        note="`8 > 2`: in order from the middle on.",
    ),
)
