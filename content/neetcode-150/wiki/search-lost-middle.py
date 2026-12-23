"""A still drawing: `high = middle - 1` throws the answer away when the middle is the first yes."""

from visuals import array, column, still

nums, target = [1, 3, 3, 5, 6, 6, 6, 9], 6
answer = nums.index(target)
low, high = 0, len(nums)
middle = (low + high) // 2
assert middle == answer, "the first middle is the answer"
cells = [*nums, "end"]

still(
    f"Find the first `{target}`. The first middle is that very place, and it gets a yes.",
    column(
        array(cells, (low, middle - 1), bad=answer, high=middle - 1),
        title="high = middle - 1",
        note="The answer is out of the frame.",
    ),
    column(
        array(cells, (low, middle), done=answer, high=middle),
        title="high = middle",
        note="The answer is still in it.",
    ),
)
