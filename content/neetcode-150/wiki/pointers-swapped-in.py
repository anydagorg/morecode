"""A still drawing: what a swap with the far end brings back has not been looked at yet."""

from visuals import array, column, still

nums = [0, 1, 2, 1, 0]


def three_parts(nums, moves_on):
    """Sorts 0, 1 and 2. Gives the list and `i` right after the swap with `high`, and the end."""
    nums = list(nums)
    low, i, high, moment = 0, 0, len(nums) - 1, None
    while i <= high:
        if nums[i] < 1:
            nums[low], nums[i] = nums[i], nums[low]
            low += 1
            i += 1
        elif nums[i] > 1:
            came = i
            nums[i], nums[high] = nums[high], nums[i]
            high -= 1
            i += moves_on
            moment = moment or (list(nums), came, i)
        else:
            i += 1
    return *moment, nums


after, came, skipped, wrong = three_parts(nums, True)
same, _, stays, good = three_parts(nums, False)
assert after == same == [0, 1, 0, 1, 2] and (came, skipped, stays) == (2, 3, 2)
assert wrong == [0, 1, 0, 1, 2] and good == sorted(nums) != wrong

still(
    "`2` was swapped to the end, and a `0` came back in its place. Below it, the finished list.",
    column(
        array(after, bad=came, i=skipped),
        array(wrong, bad=came),
        title="i moves on",
        note="Nobody ever looks at the `0`.",
    ),
    column(
        array(same, now=came, i=stays),
        array(good, done=range(len(good))),
        title="i stays",
        note="The `0` is looked at next.",
    ),
)
