"""A still drawing: jumps that may be shorter leave no gap, so the end describes all you can reach."""

from visuals import array, column, still

nums = [2, 4, 1, 1, 3, 1, 1, 1]


def after(jumps, lengths):
    """The places you can be at, or have passed through, after so many jumps at most."""
    seen = {0}
    for _ in range(jumps):
        seen |= {i + step for i in seen for step in lengths(nums[i]) if i + step < len(nums)}
    return sorted(seen)


def exactly(most):
    return [most]


def at_most(most):
    return range(1, most + 1)


def gaps(places):
    return [i for i in range(places[-1]) if i not in places]


exact = [after(jumps, exactly) for jumps in (1, 2, 3)]
free = [after(jumps, at_most) for jumps in (1, 2, 3)]
assert all(gaps(places) == [1] for places in exact) and 1 not in after(len(nums), exactly)
assert not any(gaps(places) for places in free)
assert [places[-1] for places in free] == [2, 5, 7]

still(
    "In green, the places you can reach with one, two and three jumps.",
    column(
        *(array(nums, done=places, bad=gaps(places)) for places in exact),
        title="Every jump has an exact length",
        note="Place 1 is a gap.",
    ),
    column(
        *(array(nums, (0, places[-1]), done=places) for places in free),
        title="A jump may be shorter",
        note="No gaps: the end says it all.",
    ),
)
