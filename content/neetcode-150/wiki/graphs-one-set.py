"""A still drawing: where a flood starts when nothing is remembered, and with one set of seen squares."""

from visuals import column, still, table

land = [[1, 1, 1, 0, 1], [0, 1, 0, 0, 1], [1, 1, 0, 0, 0]]
squares = [(r, c) for r, line in enumerate(land) for c, cell in enumerate(line) if cell]


def flood(start):
    seen, waiting = {start}, [start]
    while waiting:
        r, c = waiting.pop()
        for at in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            if at in squares and at not in seen:
                seen.add(at)
                waiting.append(at)
    return seen


def walk(remember):
    """The squares that start a flood, and how many squares all the floods count."""
    seen, starts, counted = set(), [], 0
    for square in squares:
        if remember and square in seen:
            continue
        island = flood(square)
        seen |= island
        starts.append(square)
        counted += len(island)
    return starts, counted


def drawn(starts, **words):
    return column(table(land, rows=range(3), cols=range(5), now=starts), **words)


(every, many), (first, few) = walk(False), walk(True)
assert (len(every), many) == (8, 40) and (len(first), few) == (2, 8)

still(
    "Two islands of ones. Each marked square starts a flood.",
    drawn(
        every,
        title="Nothing remembered",
        note=f"{len(every)} floods count {many} squares.",
    ),
    drawn(
        first,
        title="One set of seen squares",
        note=f"{len(first)} floods count {few} squares.",
    ),
)
