"""Three moments when two answers out of three still give an old or a surprising value."""

from visuals import at, column, scene, still


def moment(title, note, has, asked, extra=None):
    """The copies that have the new value, and the two that a read asks."""
    machines = ["7", "12", "3"] + ([extra] if extra else [])
    size = (62, 54) if not extra else (48, 54)
    apart, left = (74, 36) if not extra else (56, 26)
    s = scene(wide=(220, 236))
    s.part("r", "block", at(110, 200, size=(120, 60)), name="Read")
    for i, m in enumerate(machines):
        x = left + i * apart
        s.part(f"m{m}", "block", at(x, 34, size=size), name=m)
        if m in asked:
            start = 110 + (i - 1) * 40 if not extra else x
            points = [(start, 162), (start, 130), (x, 130), (x, 69)] if start != x else [(x, 162), (x, 69)]
            s.wire(f"r{m}", "r", f"m{m}", points=points)
    return column(
        s.draw(
            now=[f"r{m}" for m in asked], filled={f"m{m}": 1 for m in has},
            values={f"m{m}": "new" if m in has else "old" for m in machines} | {"r": "asks 2"},
        ),
        title=title, note=note,
    )


still(
    "W = 2 and R = 2 overlap, and a read can still surprise you in three cases.",
    moment("Still on its way", "The write isn't done. A read now can get the old value or the new one.", ["7"], ["12", "3"]),
    moment("Failed halfway", "Only machine 3 took it, so Maya saw an error. Nobody undoes it, and a read may show it.", ["3"], ["12", "3"]),
    moment("A stand-in counted", "7 and stand-in 16 made two. A read of 12 and 3 misses both.", ["7", "16"], ["12", "3"], extra="16"),
)
