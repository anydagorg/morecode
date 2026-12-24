"""A still drawing: closing an earlier bracket would shut in one that is still open."""

from visuals import array, column, still

opened = list("{[(")
closer = {"(": ")", "[": "]", "{": "}"}


def close(at):
    """The text once the bracket at `at` is closed, and what is still open inside that pair."""
    return [*opened, closer[opened[at]]], list(range(at + 1, len(opened)))


last, inside_last = close(2)
earlier, inside_earlier = close(1)
assert inside_last == [] and inside_earlier == [2]

still(
    "`{ [ (` are open. Only the one opened last can close now.",
    column(
        array(last, (2, 3), done=[2, 3]),
        title="The last one closes",
        note="Nothing is open between the two.",
    ),
    column(
        array(earlier, (1, 3), True, bad=inside_earlier),
        title="An earlier one closes",
        note="`(` is shut in, and still open.",
    ),
)
