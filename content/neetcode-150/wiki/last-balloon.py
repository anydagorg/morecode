"""A still drawing: why a range is cut at the balloon that bursts last."""

from visuals import array, column, still

balloons = [2, 3, 5, 1]
at = balloons.index(5)
gone = ["" if i == at else x for i, x in enumerate(balloons)]
still(
    "When `5` goes first, 3 and 1 become neighbours, so the two sides depend on each other. When `5` goes "
    "last, it stands between them all the time: two separate questions.",
    column(array(gone, bad=[at - 1, at + 1]), title="Burst 5 first"),
    column(array(balloons, done=at, open=[i for i in range(len(balloons)) if i != at]), title="Burst 5 last"),
)
