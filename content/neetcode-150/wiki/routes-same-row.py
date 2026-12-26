"""A still drawing: a flight that builds on the row being filled, and on the row above."""

from math import inf

from visuals import column, still, table

cities = "abcde"
flights = [
    ("a", "b", 2),
    ("a", "c", 3),
    ("b", "c", 2),
    ("b", "d", 7),
    ("c", "d", 4),
    ("c", "e", 6),
    ("d", "e", 1),
]
c, d, e = map(cities.index, "cde")


def fly(before, best):
    """One round: `before` is the row it reads, which may be the one it fills."""
    for a, b, cost in flights:
        best[b] = min(best[b], before[a] + cost)
    return best


start = dict.fromkeys(cities, inf) | {"a": 0}
one = fly(start, start.copy())
right = fly(one, one.copy())
wrong = one.copy()
fly(wrong, wrong)
assert (wrong["d"], wrong["e"], right["e"]) == (7, 8, 9)


def drawn(two, source, mark, title, note):
    cells = [[row[city] for city in cities] for row in (one, two)]
    arrows = [(source, (1, e), None, None)]
    picture = table(cells, rows=[1, 2], cols=cities, arrows=arrows, **{mark: (1, e)})
    return column(picture, title=title, note=note)


still(
    "Row 2 allows two flights to `e`.",
    drawn(wrong, (1, d), "bad", "From the row being filled", "`7 + 1 = 8`, but that is three flights."),
    drawn(right, (0, c), "done", "From the row above", "`3 + 6 = 9`, with two flights."),
)
