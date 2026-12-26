"""A still drawing: without the total 0 in front, a stretch from the first number is missed."""

from collections import Counter

from visuals import column, row, still

nums, wanted = [2, 3, -1, 1, 5, -3], 5


def count(seen):
    """How many stretches add up to `wanted`, with the totals that were seen before the start."""
    seen, total, found = Counter(seen), 0, 0
    for x in nums:
        total += x
        found += seen[total - wanted]
        seen[total] += 1
    return found


missed = [j for j in range(1, len(nums) + 1) if sum(nums[:j]) == wanted]
assert (count([]), count([0]), missed) == (3, 5, [2, 4])

now = missed[0]
totals = [sum(nums[:j]) for j in range(now + 1)]
assert totals == [0, 2, 5]
rest = [""] * (len(nums) - now)
names = ["", *nums]

still(
    f"`2 + 3 = {wanted}` begins at the first number. To find it, `{totals[now]}` looks for a total of "
    f"`{totals[now]} - {wanted} = 0`.",
    column(
        row(["", *totals[1:], *rest], "total", "number", names=names, now=now, bad=0),
        title="Without the 0",
        note=f"`2 3` is missed: {count([])} stretches found.",
    ),
    column(
        row([*totals, *rest], "total", "number", names=names, now=now, done=0),
        title="With the 0 in front",
        note=f"`2 3` counts: all {count([0])} stretches found.",
    ),
)
