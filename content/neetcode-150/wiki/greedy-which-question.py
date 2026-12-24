"""A still drawing: what the problems of each technique look like, one to a column."""

from visuals import array, column, still


def reached(jumps):
    """The furthest place after a look at each of the first three."""
    ends, end = [], 0
    for i in range(3):
        assert i <= end
        end = max(end, i + jumps[i])
        ends.append(end)
    return ends


jumps = [1, 2, 3, 1, 1, 1]
ends = reached(jumps)
assert ends == [1, 3, 5]

cards = [1, 2, 3, 3, 4, 5]
assert cards == sorted(cards) and cards[:3] == [1, 2, 3] and cards[3:] == [3, 4, 5]

still(
    "Find the picture that looks like your question.",
    column(
        *(array(jumps, (0, end), now=i) for i, end in enumerate(ends)),
        title="Furthest reach",
        note="How far, or where does it end?",
    ),
    column(
        array(cards, now=0),
        array(cards, done=range(3), now=3),
        array(cards, done=range(6)),
        title="Is the greedy choice safe?",
        note="Which one comes next?",
    ),
)
