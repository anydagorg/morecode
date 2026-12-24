"""A still drawing: the longest run can end anywhere, so the answer is the largest cell."""

from visuals import column, row, still

nums = [3, 8, 4, 1, 5, 2]
best = []
for i, x in enumerate(nums):
    best.append(1 + max((best[j] for j in range(i) if nums[j] < x), default=0))
end = best.index(max(best))
assert best[-1] == 2 and best[end] == 3 and nums[end] == 5


def table(**state):
    return row(best, "longest run ending here", "number", names=nums, **state)


still(
    f"The table is full. The longest run ends at `{nums[end]}`, and the row goes on after it.",
    column(
        table(bad=len(nums) - 1),
        title="Return the last cell",
        note=f"`{best[-1]}`: the best run that ends at {nums[-1]}.",
    ),
    column(
        table(done=end),
        title="Return the largest cell",
        note=f"`{best[end]}`: the best run of all.",
    ),
)
