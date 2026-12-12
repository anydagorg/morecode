"""The table of two sides: the fewest edits that turn one word into another."""

from visuals import play, show, table


def fewest_edits(a, b):
    m, n = len(a), len(b)
    cost = [[0] * (n + 1) for _ in range(m + 1)]
    for i in range(m + 1):
        cost[i][0] = i
    for j in range(n + 1):
        cost[0][j] = j
    show(
        f"Turn `{a}` into `{b}`. To or from an empty word, each letter is one edit: the first row and "
        "column count up.",
        draw(cost, a, b, (0, 0)),
    )
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i-1] == b[j-1]:
                cost[i][j] = cost[i-1][j-1]
            else:
                change = cost[i-1][j-1]
                remove = cost[i-1][j]
                add = cost[i][j-1]
                least = min(change, remove, add)
                cost[i][j] = least + 1
            same = a[i - 1] == b[j - 1]  # hide
            show(
                step(cost, a, b, i, j),
                draw(cost, a, b, (i, j), now=(i, j), arrows=looks(cost, same, i, j)),
                at=["if a[", "cost[i][j] = cost"] if same else ["change =", "remove =", "add =", "least =", "least + 1"],
            )
    fewest_edits.cost = cost  # hide
    return cost[m][n]


def step(cost, a, b, i, j):
    x, y, total = a[i - 1], b[j - 1], cost[i][j]
    if x == y:
        return f"Both words have `{x}` here. It costs nothing, so take the diagonal: {total}."
    if i == j == 1:
        return (
            f"`{x}` and `{y}` differ. Change `{x}` to `{y}` (the diagonal, 0), remove `{x}` (above, 1) or add `{y}` "
            f"(on the left, 1)? Changing is cheapest: 0 + 1 = {total}."
        )
    words = [
        (cost[i - 1][j - 1], f"change `{x}` to `{y}`"),
        (cost[i - 1][j], f"remove `{x}`"),
        (cost[i][j - 1], f"add `{y}`"),
    ]
    cheapest = [word for paid, word in words if paid == total - 1]
    *most, last = cheapest
    best = f"{', '.join(most)} or {last}" if most else last
    return f"`{x}` and `{y}` differ. Cheapest here: {best}. That is {total - 1} + 1 = {total}."


def looks(cost, same, i, j):
    if same:
        return [((i - 1, j - 1), (i, j), None, "now")]
    cells = [(i - 1, j - 1), (i - 1, j), (i, j - 1)]
    least = min(cost[r][c] for r, c in cells)
    return [((r, c), (i, j), None, "now" if cost[r][c] == least else None) for r, c in cells]


def draw(cost, a, b, filled, **state):
    return table(cost, ["", *a], ["", *b], filled, **state)


a, b = "lane", "plan"
answer = play(fewest_edits, a, b)
cost = fewest_edits.cost

path, i, j = [(len(a), len(b))], len(a), len(b)
edits = []
while i or j:
    if i and j and a[i - 1] == b[j - 1]:
        i, j = i - 1, j - 1
    else:
        options = {
            f"remove the `{a[i - 1]}`": (i - 1, j) if i else None,
            f"add a `{b[j - 1]}`": (i, j - 1) if j else None,
            "change": (i - 1, j - 1) if i and j else None,
        }
        cheaper = [(w, at) for w, at in options.items() if at and cost[at[0]][at[1]] == cost[i][j] - 1]
        assert len(cheaper) == 1  # one best way
        word, (i, j) = cheaper[0]
        edits.append(word)
    path.append((i, j))
by_place = sum(x != y for x, y in zip(a, b, strict=True))
assert (len(edits), by_place) == (answer, 4)
show(
    f"The last corner is the answer: {answer} edits. The green path says which: {' and '.join(reversed(edits))}. "
    f"Comparing letter by letter in place would change all {by_place}.",
    draw(cost, a, b, (len(a), len(b)), done=path, arrows=[(q, p, None, "done") for p, q in zip(path, path[1:])]),
)
