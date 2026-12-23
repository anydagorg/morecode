"""A still drawing: the three techniques on the same row, one to a column.

The cells are empty, as in `which-window.py`: the app shows three columns side by side only then.
"""

from visuals import array, column, still

r = [""] * 6

groups = [[0, 3, 5], [1, 4], [2]]
assert sorted(sum(groups, [])) == list(range(len(r))), "every item is in one group"

first, last = 2, 4
to_end, before = range(last + 1), range(first)
assert sorted(set(to_end) - set(before)) == list(range(first, last + 1)), "what is left"

still(
    "Find the picture that looks like your question.",
    column(
        array(r, now=2, done=1),
        array(r, now=4, done=0),
        array(r, now=5, done=3),
        title="Look up what you need",
        note="Has the one it needs come by before?",
    ),
    column(
        *(array(r, done=group) for group in groups),
        title="Counting and grouping",
        note="Which belong together, and how many are there?",
    ),
    column(
        array(r, (to_end[0], to_end[-1])),
        array(r, (before[0], before[-1])),
        array(r, (first, last), done=range(first, last + 1)),
        title="Prefix sums",
        note="A stretch: one total minus an earlier one.",
    ),
)
