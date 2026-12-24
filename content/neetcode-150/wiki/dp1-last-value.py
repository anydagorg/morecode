"""A still drawing: the last value is skipped or taken, and both leave a shorter row."""

from visuals import array, column, still


def best(values):
    """The largest total without two neighbours, by trying every choice."""
    return max(best(values[:-1]), best(values[:-2]) + values[-1]) if values else 0


values = [6, 7, 6, 1, 2, 9]
last = len(values) - 1
x = values[last]
skip, before = best(values[:last]), best(values[: last - 1])
assert (skip, before, before + x) == (14, 12, 21) and best(values) == 21

still(
    f"There are only two cases for the `{x}`. Each leaves the same question about a shorter row.",
    column(
        array(values, (0, last - 1)),
        title=f"Skip the {x}: five are left",
        note=f"Their best: `{skip}`.",
    ),
    column(
        array(values, (0, last - 2), bad=last - 1, done=last),
        title=f"Take the {x}: its neighbour is out",
        note=f"The best of four, + {x}: `{before + x}`.",
    ),
)
