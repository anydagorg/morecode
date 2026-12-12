"""A still drawing: the sum of a stretch is one total minus an earlier one."""

from visuals import array, column, row, still

nums = [4, 1, 6, 2, 5, 3]
totals = [0]
for x in nums:
    totals.append(totals[-1] + x)
first, last = 2, 4
stretch = sum(nums[first : last + 1])
assert totals[last + 1] - totals[first] == stretch
still(
    f"Each total is the sum of the numbers before that place. The stretch in the frame adds up to "
    f"{totals[last + 1]}, in green, minus {totals[first]}, in blue: {stretch}. That is everything up to its end, "
    "without what came before it.",
    column(
        array(nums, (first, last)),
        row(
            totals,
            "total",
            "numbers added",
            open=first,
            done=last + 1,
            arrows=[(first, last + 1, stretch)],
        ),
    ),
)
