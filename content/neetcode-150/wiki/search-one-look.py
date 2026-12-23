"""A still drawing: in a sorted list, one answer is the answer for a whole side."""

from visuals import array, column, still

nums, target = [1, 3, 5, 6, 6, 9], 6
first = nums.index(target)


def look(middle):
    """The number looked at, and below it all the answers that are known then."""
    yes = nums[middle] >= target
    side = range(middle, len(nums)) if yes else range(middle + 1)
    assert all((nums[i] >= target) == yes for i in side), "the whole side has this answer"
    left = (0, middle) if yes else (middle + 1, len(nums) - 1)
    assert left[0] <= first <= left[1], "the first yes is still in the frame"
    known = [("yes" if yes else "no") if i in side else "?" for i in range(len(nums))]
    return array(nums, now=middle), array(known, left)


still(
    f"Is it at least {target}? One look answers for a whole side. The frame is where the first yes can be.",
    column(
        *look(2),
        title="A no: all before it are no",
        note="`5` is not the first yes, so it goes too.",
    ),
    column(
        *look(3),
        title="A yes: all after it are yes",
        note="`6` may be the first yes, so it stays.",
    ),
)
