"""A still drawing: the calls of a power by halves, when the half is asked for twice, and once."""

from visuals import column, graph, still

exponent = 8


def calls(times):
    """The calls for `exponent`, each asking `times` times for its half, as (row, place) with what
    they are asked."""
    found, level, n = {}, 0, exponent
    while True:
        for i in range(times**level):
            found[level, i] = n
        if n == 1:
            return found
        level, n = level + 1, n // 2


def drawn(times, **state):
    asked = calls(times)
    width = max(i for _, i in asked) + 1
    # Two nodes of a graph can't share a name, so the text is set after it is drawn.
    places = {
        f"{level}_{i}": ((i + 0.5) * width / times**level - 0.5, level) for level, i in asked
    }
    edges = [(f"{level - 1}_{i // times}", f"{level}_{i}") for level, i in asked if level]
    picture = graph(places, edges).draw(**state)
    for node in picture["nodes"]:
        level, i = node["id"].split("_")
        node["text"] = str(asked[int(level), int(i)])
    return picture


twice, once = calls(2), calls(1)
multiplied = [sum(n > 1 for n in asked.values()) for asked in (twice, once)]
assert multiplied == [exponent - 1, 3], "asking twice is as slow as multiplying one by one"

still(
    "Each circle is a call for that power. The red ones work out what is known already.",
    column(
        drawn(2, bad=[f"{level}_{i}" for level, i in twice if i]),
        title="Two calls for the half",
        note=f"{multiplied[0]} multiplications: nothing is saved.",
    ),
    column(
        drawn(1, done=[f"{level}_{i}" for level, i in once]),
        title="One call, and its result squared",
        note=f"{multiplied[1]} multiplications.",
    ),
)
