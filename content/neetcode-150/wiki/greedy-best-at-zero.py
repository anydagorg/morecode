"""A still drawing: `best` starts at 0, and no negative number can ever beat it."""

from visuals import column, row, still

nums = [-3, -1, -4, -2]


def best_after_each(best):
    """`best` after each number, from what it starts at."""
    seen, current = [], 0
    for x in nums:
        current = max(current, 0) + x
        best = max(best, current)
        seen.append(best)
    return seen


wrong, good = best_after_each(0), best_after_each(nums[0])
sums = [sum(nums[i:j]) for i in range(len(nums)) for j in range(i + 1, len(nums) + 1)]
assert good[-1] == max(sums) == -1 and wrong[-1] == 0 not in sums
end = len(nums) - 1

still(
    "The largest sum of neighbours, when every number is negative.",
    column(
        row(wrong, top="best", below="number", names=nums, bad=end),
        title="best starts at 0",
        note="No neighbours have the sum `0`.",
    ),
    column(
        row(good, top="best", below="number", names=nums, done=end),
        title="best starts at the first number",
        note="`-1` alone is the largest sum.",
    ),
)
