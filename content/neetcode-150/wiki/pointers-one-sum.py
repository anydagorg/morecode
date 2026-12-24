"""A still drawing: one sum with the smallest partner rules out every pair of the largest number."""

from visuals import array, column, row, still

nums, target = [1, 3, 4, 6, 8, 11], 10
*partners, last = nums
sums = [partner + last for partner in partners]
assert nums == sorted(nums) and sums == sorted(sums), "a larger partner gives a larger sum"
assert sums[0] > target, "so all of them are too large"

still(
    f"Two numbers have to add up to {target}. One sum is enough to rule out `{last}` for good.",
    column(
        array(nums, now=0, bad=len(nums) - 1),
        title=f"{last} with the smallest: {sums[0]}",
        note=f"Over {target} with its best partner.",
    ),
    column(
        row(sums, f"sum with {last}", "partner", names=partners, bad=range(len(sums))),
        title=f"{last} with any partner: too large",
        note=f"One sum rules out all {len(sums)} pairs.",
    ),
)
