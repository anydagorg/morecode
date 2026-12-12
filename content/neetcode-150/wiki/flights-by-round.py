"""The table: the cheapest cost to each place, with one more flight allowed in each row."""

from math import inf

from visuals import play, show, table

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
rows = []
ROUNDS = 2


def cheapest(cities, flights, start, rounds):
    best = {city: inf for city in cities}
    best[start] = 0
    rows.append(best)  # hide
    show(
        "Each row allows one flight more. With no flight you are still in `a`, for 0, and nothing else "
        "can be reached: ∞.",
        draw(),
        at=["best = {", "best[start]"],
    )
    for _ in range(rounds):
        before = best
        best = before.copy()
        rows.append(best)  # hide
        turn = len(rows) - 1  # hide
        show(
            f"Row {turn}: at most {turn} flight{'s' if turn > 1 else ''}. Begin with a copy of the row "
            "above, as nobody has to fly.",
            draw(),
            at=["before = best", "best = before"],
        )
        nowhere, again = [], []  # hide
        for a, b, cost in flights:
            new = before[a] + cost
            old = best[b]  # hide
            if new < best[b]:
                best[b] = new
            if a == "a" and turn == 2:  # hide
                again.append(new)  # hide
            elif new == inf and turn == 1:  # hide
                nowhere.append(a)  # hide
            else:
                if again:  # hide
                    assert again == [best["b"], best["c"]]  # hide
                    show(
                        f"The two flights from `a` give {again[0]} and {again[1]} again, which is no better.",
                        draw(),
                        at=["for a, b, cost", "new = before"],
                    )
                    again = []  # hide
                show(
                    flies(a, b, cost, new, old, best[a]),
                    draw((a, b), new < old),
                    at=["new = before", *(["best[b] ="] if new < old else [])],
                    flight=f"{a} to {b}, {cost}",
                )
        if nowhere:  # hide
            show(
                "The other flights start where the row above says ∞, so they can't be taken yet.",
                draw(),
                at=["for a, b, cost", "new = before"],
            )
    return best


def flies(a, b, cost, new, old, here):
    """What one flight gives; the row above is what it may build on."""
    if new == inf:
        return (
            f"From `{a}` to `{b}` for {cost}. The {here} for `{a}` in this row already takes 2 flights. "
            f"The row above says ∞, so this flight can't be taken yet."
        )
    way = f"From `{a}` to `{b}`: {new - cost} in the row above, + {cost} = {new}."
    if old == inf:
        return f"{way} The first way to `{b}`."
    if new < old:
        return f"{way} Better than {old}."
    return f"{way} Not better than {old}, so `{b}` keeps it."


def draw(flight=None, better=False, done=None):
    last = len(rows) - 1
    cells = [[row[city] for city in cities] for row in rows]
    cells += [[None] * len(cities)] * (ROUNDS + 1 - len(rows))
    if not flight:
        return table(cells, rows=range(ROUNDS + 1), cols=cities, done=done)
    a, b = map(cities.index, flight)
    return table(
        cells,
        rows=range(ROUNDS + 1),
        cols=cities,
        now=(last, b),
        arrows=[((last - 1, a), (last, b), None, "now" if better else None)],
    )


best = play(cheapest, cities, flights, "a", ROUNDS)
assert best == {"a": 0, "b": 2, "c": 3, "d": 7, "e": 9}
assert best["d"] + 1 == 8
show(
    "With one stop, so two flights, `e` costs 9, by `c`. Going by `c` and `d` costs only 8, but takes "
    "three flights. A row 3 would show it.",
    draw(done=(ROUNDS, 4)),
)
