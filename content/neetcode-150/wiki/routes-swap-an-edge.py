"""A still drawing: a dear edge between two groups, swapped for the cheapest one between them."""

from visuals import column, graph, still

places = {"a": (0, 1), "b": (1, 0), "c": (1, 2), "d": (2, 1), "e": (3, 2)}
costs = {
    ("a", "b"): 2,
    ("a", "c"): 3,
    ("b", "c"): 2,
    ("b", "d"): 7,
    ("c", "d"): 4,
    ("c", "e"): 6,
    ("d", "e"): 1,
}
g = graph(places, list(costs))

one, other = set("abc"), set("de")
inside = [("a", "b"), ("b", "c"), ("d", "e")]
between = [edge for edge in costs if len(one & set(edge)) == 1]
assert between == [("b", "d"), ("c", "d"), ("c", "e")]
cheap = min(between, key=costs.get)
dear = ("c", "e")
assert cheap == ("c", "d")


def total(edge):
    return sum(costs[e] for e in [*inside, edge])


assert (total(dear), total(cheap)) == (11, 9)


def drawn(edge, mark, title):
    marks = {"done": list(inside)}
    marks[mark] = [*marks.get(mark, []), edge]
    note = f"All five are connected, for {total(edge)}."
    return column(g.draw(**marks, labels=costs), title=title, note=note)


still(
    "Three edges can join `a b c` and `d e`. The cheapest does it as well as any.",
    drawn(dear, "bad", f"Joined by {'-'.join(dear)}, for {costs[dear]}"),
    drawn(cheap, "done", f"Swapped for {'-'.join(cheap)}, for {costs[cheap]}"),
)
