"""The table of one row: each item is taken or skipped."""

from itertools import pairwise

from visuals import play, row, show


def best_total(values):
    best = []
    for i, x in enumerate(values):
        skip = best[i - 1] if i >= 1 else 0
        take = x + (best[i - 2] if i >= 2 else 0)
        if i:  # hide
            show(
                f"Value {x}. Skip it and keep {skip}, or take it "
                + (
                    f"with the best from before its neighbour: {x} + {best[i - 2]} = {take}."
                    if i >= 2
                    else f"instead of its neighbour: {take}."
                ),
                draw(values, best, now=i, arrows=ways(i, x)),
                at=["skip =", "take ="],
            )
        best.append(max(skip, take))
        if i:  # hide
            taken = take > skip  # hide
            assert take != skip  # hide
            show(
                f"{take if taken else skip} is more, so {'take' if taken else 'skip'} the {x}.",
                draw(values, best, now=i, arrows=ways(i, x, taken)),
                at="best.append",
            )
        else:
            show(
                f"Value {x} is the first. Nothing is beside it yet, so take it.",
                draw(values, best, now=i),
            )
    best_total.best = best  # hide
    return best[-1]


def ways(i, x, taken=None):
    found = [(i - 1, i, "skip", "now" if taken is False else None)]
    if i >= 2:
        found.append((i - 2, i, f"+{x}", "now" if taken else None))
    return found


def draw(values, best, **state):
    cells = best + [None] * (len(values) - len(best))
    return row(cells, "best so far", "value", names=values, **state)


values = [6, 7, 6, 1, 2, 9]
answer = play(best_total, values)
best = best_total.best

picked, path, i = [], [], len(values) - 1
while i >= 0:
    if i and best[i] == best[i - 1]:
        path.append((i - 1, i, "skip", "done"))
        i -= 1
    else:
        picked.append(i)
        if i >= 2:
            path.append((i - 2, i, f"+{values[i]}", "done"))
        i -= 2
picked.reverse()
assert sum(values[i] for i in picked) == answer
assert all(b - a > 1 for a, b in pairwise(picked))

greedy = []
for i in sorted(range(len(values)), key=lambda i: -values[i]):
    if all(abs(i - j) > 1 for j in greedy):
        greedy.append(i)
assert sum(values[i] for i in greedy) < answer
show(
    f"The best is {answer}: {' + '.join(str(values[i]) for i in picked)}, in green. Always taking the "
    f"largest value left gives less: {' + '.join(str(values[i]) for i in greedy)} = "
    f"{sum(values[i] for i in greedy)}.",
    draw(values, best, done=picked, arrows=path),
)
