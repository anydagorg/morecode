"""A still drawing: the number at `right - k` goes out, and the one after it leaves a hole."""

from visuals import array, column, still

nums, k, right = [4, -1, 2, 6, -3, 5, 1], 3, 5
before = set(range(right - k, right))


def counted(out):
    """The numbers in the total once `right` came in and `out` went out."""
    return sorted(before - {out} | {right})


wrong, good = counted(right - k + 1), counted(right - k)
assert good == list(range(right - k + 1, right + 1)), "three neighbours"
assert [nums[i] for i in wrong] == [2, -3, 5] and sum(nums[i] for i in wrong) == 4
assert [nums[i] for i in good] == [6, -3, 5] and sum(nums[i] for i in good) == 8

still(
    "`5` comes in at `right`, and the block holds three. The marked numbers are in the total.",
    column(
        array(nums, bad=wrong, right=right, out=right - k + 1),
        title="right - k + 1 goes out",
        note="`2 - 3 + 5 = 4`. Not neighbours.",
    ),
    column(
        array(nums, (good[0], good[-1]), done=good, right=right, out=right - k),
        title="right - k goes out",
        note="`6 - 3 + 5 = 8`. Three neighbours.",
    ),
)
