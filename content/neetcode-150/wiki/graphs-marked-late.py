"""A still drawing: a square that is marked only when it is taken can wait twice."""

from visuals import array, column, still, table

names = [["a", "b"], ["c", "d"]]


def flood(late, takes):
    """What was taken and what waits, after `takes` squares."""
    waiting, seen, taken = [(0, 0)], set() if late else {(0, 0)}, []
    for _ in range(takes):
        r, c = waiting.pop()
        taken.append((r, c))
        seen.add((r, c))
        for at in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            if at[0] in (0, 1) and at[1] in (0, 1) and at not in seen:
                waiting.append(at)
                if not late:
                    seen.add(at)
    return taken, [names[r][c] for r, c in waiting]


(taken, twice), (same, once) = flood(True, 3), flood(False, 3)
assert taken == same == [(0, 0), (0, 1), (1, 1)]
assert twice == ["c", "c"] and once == ["c"]

grid = {"rows": range(2), "cols": range(2), "done": taken}
still(
    "`a`, `b` and `d` are taken, in green. Below the grid are the squares that wait.",
    column(
        table(names, bad=(1, 0), **grid),
        array(twice, bad=[0, 1]),
        title="Marked when taken out",
        note="`c` will be counted twice.",
    ),
    column(
        table(names, open=(1, 0), **grid),
        array([*once, ""], open=0),
        title="Marked when put in",
        note="`c` will be counted once.",
    ),
)
