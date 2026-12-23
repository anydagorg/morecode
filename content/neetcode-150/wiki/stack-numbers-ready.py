"""A still drawing: an operator between its numbers comes too early, one after them does not."""

from visuals import array, column, still

between, after = "2 + 3 * 4".split(), "2 3 4 * +".split()
early, late = between.index("+"), after.index("+")
assert between[early + 1 :] == ["3", "*", "4"], "the second number is not read yet"
assert after[1:late] == ["3", "4", "*"], "the second number is worked out"
assert 2 + 3 * 4 == 14

still(
    "The same formula, written in two ways. You have just read the `+`.",
    column(
        array(between, (0, early), now=early, done=0, bad=range(early + 1, 5)),
        title="Operator in the middle",
        note="Its second number is still to come.",
    ),
    column(
        array(after, (0, late), now=late, done=range(late)),
        title="Operator last",
        note="Both are there: `2`, and `3 × 4 = 12`.",
    ),
)
