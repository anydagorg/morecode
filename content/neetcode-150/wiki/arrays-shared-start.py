"""A still drawing: what comes before a stretch is in both totals, so taking one away leaves the stretch."""

from visuals import array, column, still

nums = [4, 1, 6, 2, 5, 3]
first, last = 2, 4
before, inside = nums[:first], nums[first : last + 1]
total, earlier = sum(nums[: last + 1]), sum(before)
assert (total, earlier, total - earlier, sum(inside)) == (18, 5, 13, 13)

still(
    f"`4` and `1` are in both totals. Take them away, and `6 + 2 + 5 = {total - earlier}` "
    "is left.",
    column(
        array(nums, (0, last), open=range(first), done=range(first, last + 1)),
        title="The total at the end of the stretch",
        note=f"`4 + 1 + 6 + 2 + 5 = {total}`",
    ),
    column(
        array(nums, (0, first - 1), open=range(first)),
        title="The total before it",
        note=f"`4 + 1 = {earlier}`",
    ),
)
