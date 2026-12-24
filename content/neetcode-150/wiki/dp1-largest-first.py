"""A still drawing: the largest value left can rule out two that are worth more together."""

from itertools import combinations

from visuals import array, column, still

values = [6, 7, 6, 1, 2, 9]
greedy = []
for i in sorted(range(len(values)), key=lambda i: -values[i]):
    if all(abs(i - j) > 1 for j in greedy):
        greedy.append(i)
allowed = [
    pick
    for n in range(1, len(values))
    for pick in combinations(range(len(values)), n)
    if all(b - a > 1 for a, b in zip(pick, pick[1:]))
]
best = max(allowed, key=lambda pick: sum(values[i] for i in pick))


def total(picks):
    return f"`{' + '.join(str(values[i]) for i in picks)} = {sum(values[i] for i in picks)}`"


assert [values[i] for i in greedy] == [9, 7, 1] and best == (0, 2, 5)

still(
    "After the `9`, the `7` is the largest left. But it rules out both `6`, which are worth more.",
    column(
        array(values, now=[i for i in greedy if values[i] != 7], bad=1),
        title="Always the largest left",
        note=f"{total(greedy)}.",
    ),
    column(
        array(values, done=list(best)),
        title="Both choices worked out",
        note=f"{total(best)}.",
    ),
)
