"""A still drawing: with two numbers left the middle is the first, and `<` throws the answer away."""

from operator import le, lt

from visuals import array, column, still

nums, target = [11, 12, 15, 1, 2, 4, 5, 6, 8], 1


def step(low, high, in_order):
    """The range after one step of the search."""
    middle = (low + high) // 2
    if in_order(nums[low], nums[middle]):
        go_left = nums[low] <= target < nums[middle]
    else:
        go_left = not nums[middle] < target <= nums[high]
    return (low, middle - 1) if go_left else (middle + 1, high)


two = step(*step(0, len(nums) - 1, le), le)
assert two == step(*step(0, len(nums) - 1, lt), lt) == (2, 3), "both get here"
answer = nums.index(target)
wrong, good = step(*two, lt), step(*two, le)
assert wrong[0] > wrong[1] and good == (answer, answer)

still(
    "Find `1`. Two numbers are left, and the middle, `15`, is also the first of them.",
    column(
        array(nums, two, now=two[0]),
        array(nums, wrong, bad=answer),
        title="nums[low] < nums[middle]",
        note="No, so it goes left. `1` is lost.",
    ),
    column(
        array(nums, two, now=two[0]),
        array(nums, good, done=answer),
        title="nums[low] <= nums[middle]",
        note="Yes, so it goes right. `1` is found.",
    ),
)
