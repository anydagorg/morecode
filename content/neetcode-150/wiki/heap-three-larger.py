"""A still drawing: a number with `k` larger ones is out of the k largest for good."""

from visuals import array, column, still

nums, k, x = [5, 2, 8, 4, 9, 1, 6], 3, 2
at = nums.index(x)


def after(n, **mark):
    """The row once `n` numbers came, with those larger than `x` marked."""
    larger = [i for i in range(n) if nums[i] > x]
    assert (len(larger) >= k) == ("bad" in mark)
    return array(nums[:n] + ["·"] * (len(nums) - n), open=larger, **mark)


assert x in sorted(nums[:3])[-k:] and x not in sorted(nums[:4])[-k:]
assert sum(n > x for n in nums[:3]) == 2 and sum(n > x for n in nums[:4]) == 3

still(
    f"Is `{x}` one of the three largest? The marked numbers are larger than `{x}`.",
    column(
        after(2, done=at),
        after(3, done=at),
        title="Up to two are larger: it stays",
        note=f"`{x}` is still one of the three largest.",
    ),
    column(
        after(4, bad=at),
        after(7, bad=at),
        title="Three are larger: it leaves",
        note="Later numbers can't change that.",
    ),
)
