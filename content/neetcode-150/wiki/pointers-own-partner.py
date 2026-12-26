"""A still drawing: with `<=` the last number left is added to itself."""

from operator import le, lt

from visuals import array, column, still

nums, target = [1, 3, 4, 6, 8, 11], 8


def search(goes_on):
    """Where the pointers are when the loop ends, and whether it says it found a pair."""
    left, right = 0, len(nums) - 1
    while goes_on(left, right):
        total = nums[left] + nums[right]
        if total == target:
            return left, right, True
        if total < target:
            left += 1
        else:
            right -= 1
    return left, right, False


wrong, good = search(le), search(lt)
assert wrong == (2, 2, True) and good == (2, 2, False)
assert not any(a + b == target for i, a in enumerate(nums) for b in nums[:i]), "there is no pair"

still(
    f"No two of these numbers add up to {target}. The pointers have met at `4`.",
    column(
        array(nums, bad=2, left=2, right=2),
        title="With <= the loop goes on",
        note="`4 + 4 = 8`: one number, used twice.",
    ),
    column(
        array(nums, left=2, right=2),
        title="With < the loop ends",
        note="There is no pair, so it gives `None`.",
    ),
)
