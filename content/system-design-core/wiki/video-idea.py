"""The start of a film, cut every 6 seconds and kept in three sizes, and the pieces one player took."""

from visuals import at, column, scene, still

SECONDS = 6
SIZES = [("1080p", 5.0), ("720p", 2.5), ("360p", 0.5)]  # megabits a second
TOOK = [2, 0, 0, 2, 0]  # the size each segment was taken in
LINE = [10, 10, 10, 1, 10]  # what the network gave, in megabits a second
assert all(SIZES[size][1] < line for size, line in zip(TOOK, LINE))


def weight(rate):
    """A segment in megabits: at 10 a second, how long it takes is easy to see."""
    return f"{rate * SECONDS:g} Mb"


assert [weight(rate) for _, rate in SIZES] == ["30 Mb", "15 Mb", "3 Mb"]

s = scene(wide=(680, 236), narrow=(340, 226))
values, taken = {}, []
for col, size in enumerate(TOOK):
    for row, (name, rate) in enumerate(SIZES):
        id = f"c{col}r{row}"
        s.part(id, "block", at(68 + col * 136, 38 + row * 80, size=(100, 58)), at(34 + col * 68, 36 + row * 77, size=(50, 56)), name=name)
        values[id] = weight(rate)
    taken.append(f"c{col}r{size}")
for i, (one, two) in enumerate(zip(TOOK, TOOK[1:])):
    x, y, down = 34 + i * 68, 36 + one * 77, 36 + two * 77  # the way on a phone, through the gap
    way = [(x + 27, y), (x + 34, y), (x + 34, down), (x + 41, down)] if one != two else [(x + 27, y), (x + 41, y)]
    s.wire(f"w{i}", taken[i], taken[i + 1], plain=True, narrow={"points": way})
still(
    "Each column is 6 seconds of a film. The line joins the sizes the player took.",
    column(s.draw(now=[f"w{i}" for i in range(4)], filled={id: 1 for id in taken}, values=values)),
)
