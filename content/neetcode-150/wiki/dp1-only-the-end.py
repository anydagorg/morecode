"""A still drawing: whether a number can join a run depends on the run's last number alone."""

from visuals import array, column, still

nums = [3, 8, 4, 1, 5, 2]
three, eight, four, five = 0, 1, 2, 4
assert nums[three] < nums[four] < nums[five] < nums[eight]

still(
    "Two runs of two numbers, and `5` comes next. Only the last number of a run decides.",
    column(
        array(nums, done=[three, four, five]),
        title="The run ends with 4",
        note="`4 < 5`, so it grows: `3, 4, 5`.",
    ),
    column(
        array(nums, open=three, bad=eight, now=five),
        title="The run ends with 8",
        note="`8 > 5`, so `5` can't join.",
    ),
)
