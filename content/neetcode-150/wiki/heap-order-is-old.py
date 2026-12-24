"""A still drawing: what goes back changes the order, so sorting once is not enough."""

from visuals import array, column, still

sizes = [9, 6, 5, 4]
left = sizes[0] - sizes[1]
old = [left, *sizes[2:]]
new = sorted(old, reverse=True)
assert left == 3 and old == [3, 5, 4] and new == [5, 4, 3]
assert old[0] != max(old)

still(
    f"The two largest meet, and the difference goes back: `{sizes[0]} - {sizes[1]} = {left}`. "
    "Which two are next?",
    column(
        array(sizes, now=[0, 1]),
        array([*old, "·"], bad=0),
        title="Sorted once",
        note=f"`{left}` is in front, but too small.",
    ),
    column(
        array(sizes, now=[0, 1]),
        array([*new, "·"], done=[0, 1]),
        title="The largest first, every time",
        note=f"`{new[0]}` and `{new[1]}` are next. `{left}` waits.",
    ),
)
