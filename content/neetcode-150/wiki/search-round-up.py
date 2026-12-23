"""A still drawing: a part of an hour is a whole one, so the hours are rounded up."""

from math import ceil

from visuals import array, column, still

pile, speed = 5, 3
down, up = pile // speed, (pile + speed - 1) // speed
assert (down, up) == (1, 2) and up == ceil(pile / speed) == -(-pile // speed)


def eaten(hours):
    """The hour in which each banana is eaten, `?` for never."""
    return [i // speed + 1 if i < hours * speed else "?" for i in range(pile)]


short, full = eaten(down), eaten(up)
assert short.count("?") == 2 and "?" not in full

still(
    f"A pile of {pile} at speed {speed}. Each banana shows the hour in which it is eaten.",
    column(
        array(short, bad=[i for i, hour in enumerate(short) if hour == "?"]),
        title=f"Rounded down: {down} hour",
        note=f"`{pile} // {speed} = {down}`. Two are left over.",
    ),
    column(
        array(full, done=range(pile)),
        title=f"Rounded up: {up} hours",
        note=f"`({pile} + {speed} - 1) // {speed} = {up}`. All are eaten.",
    ),
)
