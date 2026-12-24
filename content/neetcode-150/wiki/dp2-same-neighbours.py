"""A still drawing: while 5 waits, a range earns the same whatever happens behind it."""

from visuals import array, column, still

balloons = [2, 3, 5, 1]


def earned(order):
    """What each balloon of `order` gives as it bursts."""
    there, points = list(balloons), {}
    for x in order:
        i = there.index(x)
        sides = [1, *there, 1]
        points[x] = sides[i] * x * sides[i + 2]
        there.pop(i)
    return points


early, late = earned([3, 2, 1, 5]), earned([1, 3, 2, 5])
assert early == late and (early[3], early[2]) == (30, 10)
note = f"Burst `3`, then `2`: {early[3]} + {early[2]} = {early[3] + early[2]}."

still(
    "`5` waits until the end, so the framed range has the same neighbours all the time. It needs only one "
    "answer.",
    column(array(balloons, (0, 1), open=2), title="While 1 is still there", note=note),
    column(array([2, 3, 5, ""], (0, 1), open=2), title="After 1 has gone", note=note),
)
