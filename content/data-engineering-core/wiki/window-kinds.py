"""Dan's five clicks, cut into windows in four ways."""

from visuals import at, column, scene, still

CLICKS = [1, 3, 4, 11, 13]  # minutes after 12:00
BEGIN, END, PX = -5, 20, 11.2


def count(first, last):
    """The clicks from `first` up to and without `last`."""
    return sum(first <= t < last for t in CLICKS)


def x(minute):
    return 18 + (minute - BEGIN) * PX


def cut(title, note, windows):
    """`windows` are (row, first, last, how many)."""
    s = scene(wide=(320, 200))
    s.part("title", "none", (160, 12), name=title, note=note)
    for i, t in enumerate(CLICKS):
        s.part(f"c{i}", "block", at(x(t), 58, size=(9, 16)))
    for t in (0, 10, 20):
        s.part(f"t{t}", "none", (x(t), 82), name=f"12:{t:02}")
    for i, (row, first, last, _) in enumerate(windows):
        s.part(f"w{i}", "block", at(x((first + last) / 2), 110 + row * 30, size=((last - first) * PX - 3, 25)))
    return s.draw(
        filled={f"c{i}": 1 for i in range(len(CLICKS))},
        badges={f"w{i}": str(n) for i, (*_, n) in enumerate(windows)},
    )


tumbling = [(0, a, a + 5, count(a, a + 5)) for a in range(BEGIN, END, 5)]
assert [n for *_, n in tumbling] == [0, 3, 0, 2, 0]
hopping = [(i % 2, a, a + 10, count(a, a + 10)) for i, a in enumerate(range(BEGIN, END - 5, 5))]
assert [n for *_, n in hopping] == [3, 3, 2, 2] and sum(n for *_, n in hopping) == 2 * len(CLICKS)
sliding = [([0, 1, 2, 0, 1][i], t - 5, t, sum(t - 5 <= other <= t for other in CLICKS)) for i, t in enumerate(CLICKS)]
assert [n for *_, n in sliding] == [1, 2, 3, 1, 2]
GAP, sessions = 5, [[CLICKS[0]]]
for t in CLICKS[1:]:
    if t - sessions[-1][-1] < GAP:
        sessions[-1].append(t)
    else:
        sessions.append([t])
assert sessions == [[1, 3, 4], [11, 13]]

still(
    "Dan's clicks of 12:01, 12:03, 12:04, 12:11 and 12:13, and how many each window has.",
    column(
        cut("Tumbling", "every 5 minutes, 5 long", tumbling),
        cut("Hopping", "every 5 minutes, 10 long", hopping),
    ),
    column(
        cut("Sliding", "the 5 before each click", sliding),
        cut("Session", "until 5 quiet minutes", [(0, min(one) - 0.5, max(one) + 0.5, len(one)) for one in sessions]),
    ),
)
