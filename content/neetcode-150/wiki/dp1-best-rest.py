"""A still drawing: with the last coin fixed, only the best way to make the rest can win."""

from visuals import array, column, still

amount, last = 6, 3
slow, best = [1, 1, 1], [3]
assert sum(slow) == sum(best) == amount - last

still(
    f"Two ways to make `{amount}` that end with coin `{last}`. Both have to make `{amount - last}` first.",
    column(
        array([*slow, last], bad=range(len(slow)), now=len(slow)),
        title="The rest in three coins",
        note=f"`{len(slow)} + 1` = {len(slow) + 1} coins. It never wins.",
    ),
    column(
        array([*best, last], done=0, now=1),
        title="The rest in one coin",
        note=f"`{len(best)} + 1` = {len(best) + 1} coins.",
    ),
)
