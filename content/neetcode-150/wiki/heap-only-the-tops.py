"""A still drawing: the two numbers at the cut give the median, whatever the order of the rest."""

from statistics import median

from visuals import array, column, still

nums = sorted([5, 2, 8, 9, 3, 6])
half = len(nums) // 2
low, high = nums[half - 1], nums[half]
tops = [half - 1, half]
known = [f"≤{low}"] * (half - 1) + [low, high] + [f"≥{high}"] * (half - 1)
assert (low + high) / 2 == median(nums) == 5.5
assert all(x <= low for x in nums[:half]) and all(x >= high for x in nums[half:])

still(
    f"The median of six numbers, with the smaller half in the frame: ({low} + {high}) / 2 = {median(nums)}.",
    column(
        array(nums, (0, half - 1), done=tops),
        title="A sorted list knows every place",
        note="More than the question needs.",
    ),
    column(
        array(known, (0, half - 1), done=tops),
        title="Two heaps know their tops",
        note="The others only need a side.",
    ),
)
