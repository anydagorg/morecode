"""A still drawing: a smaller value that came earlier is finished, one that came later waits."""

from visuals import array, column, still

nums, k = [6, 2, 4, 3, 5, 1], 3
six, two, four = 0, 1, 2
windows = [(first, first + k - 1) for first in range(len(nums) - k + 1)]
since = [w for w in windows if w[1] >= four]  # from when `4` comes in
both = since[:2]


def largest(window):
    return max(range(window[0], window[1] + 1), key=lambda i: nums[i])


with_two = [w for w in since if w[0] <= two]
assert with_two == both and all(w[0] <= four <= w[1] for w in with_two), "`4` outlasts `2`"
assert [largest(w) for w in both] == [six, four], "`4` wins once `6` has left"

still(
    "`4` comes in. It sends `2` away, and waits behind `6`.",
    column(
        *(array(nums, w, now=four, bad=two) for w in both),
        title="Smaller and earlier: finished",
        note="`2` leaves first, and `4` is larger.",
    ),
    column(
        *(array(nums, w, open=four, done=largest(w)) for w in both),
        title="Smaller and later: it waits",
        note="`6` leaves first. Then `4` is the largest.",
    ),
)
