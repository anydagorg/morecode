"""A still drawing: looking for a repeat by comparing every pair, and by remembering."""

from visuals import column, row, still, table

nums = [7, 3, 9, 5, 3]
pairs = [(i, j) for i in range(len(nums)) for j in range(i + 1, len(nums))]
same = [(i, j) for i, j in pairs if nums[i] == nums[j]]
seen = ["yes" if x in nums[:i] else "no" for i, x in enumerate(nums)]
assert len(pairs) == 10 and len(same) == 1 and seen.count("yes") == 1
still(
    "Does a number repeat? Green is the repeat.",
    column(
        table(
            [["?" if (i, j) in pairs else "" for j in range(len(nums))] for i in range(len(nums))],
            nums,
            nums,
            open=pairs,
            done=same,
        ),
        title="Compare every pair",
        note=f"{len(nums)} numbers, {len(pairs)} questions.",
    ),
    column(
        row(
            seen,
            "seen before?",
            "number",
            names=nums,
            open=range(len(nums)),
            done=seen.index("yes"),
        ),
        title="Remember what you saw",
        note=f"One question for each number: {len(nums)}.",
    ),
)
