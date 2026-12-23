"""The two rates worth knowing by heart: a million and a billion requests a day."""

from visuals import at, column, scene, still

DAY = 24 * 60 * 60
assert DAY == 86_400
assert round(1_000_000 / DAY) == 12
assert round(1_000_000_000 / DAY, -3) == 12_000


def anchor(title, a_day, a_second, width, **marks):
    s = scene(wide=(280, 250))
    s.part("day", "person", at(66, 40, beside=True), name=a_day, note="requests a day", big=True)
    s.part("second", "server", at(66, 206, beside=True), name=a_second, note="requests a second", big=True)
    s.wire("rate", "day", "second", label="÷ 86,400 s", width=width, points=[(66, 92), (66, 154)])
    return column(s.draw(**marks), title=title)


still(
    "A day has 86,400 seconds. A thousand times the requests, a thousand times the rate.",
    anchor("A million a day", "1M", "≈ 12", 3),
    anchor("A billion a day", "1B", "≈ 12,000", 28, now="rate"),
)
