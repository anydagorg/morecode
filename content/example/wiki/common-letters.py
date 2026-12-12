"""The table of two sides: the longest common subsequence of two words."""

from visuals import play, show, table


def common(a, b):
    m, n = len(a), len(b)
    best = [[0] * (n + 1) for i in range(m + 1)]
    show(
        f"Compare `{a}` with `{b}`. With one word empty nothing is in common, so the first row and column are 0.",
        draw(best, (0, 0)),
    )
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            if a[i-1] == b[j-1]:
                best[i][j] = best[i-1][j-1] + 1
                show(
                    f"Both letters are `{a[i - 1]}`: take the diagonal, {best[i - 1][j - 1]}, and add 1.",
                    draw(best, (i, j), now=(i, j), arrows=[((i - 1, j - 1), (i, j), None, "now")]),
                    at=["if a", "best[i-1][j-1] + 1"],
                )
            else:
                best[i][j] = max(best[i-1][j],
                                 best[i][j-1])
                above, left = best[i - 1][j], best[i][j - 1]  # hide
                show(
                    f"`{a[i - 1]}` and `{b[j - 1]}` differ: keep the larger of above ({above}) and left ({left}).",
                    draw(
                        best,
                        (i, j),
                        now=(i, j),
                        arrows=[
                            ((i - 1, j), (i, j), None, "now" if above >= left else None),
                            ((i, j - 1), (i, j), None, "now" if left >= above else None),
                        ],
                    ),
                    at=["if a", "max("],
                )
    common.best = best  # hide
    return best[m][n]


def draw(best, filled, **state):
    return table(best, ["", *a], ["", *b], filled, **state)


a, b = "ace", "abcde"
answer = play(common, a, b)
best = common.best

matched, i, j = [], len(a), len(b)
while i and j:
    if a[i - 1] == b[j - 1]:
        matched.append((i, j))
        i, j = i - 1, j - 1
    elif best[i - 1][j] >= best[i][j - 1]:
        i -= 1
    else:
        j -= 1
*most, last = [a[i - 1] for i, _ in reversed(matched)]
show(
    f"The last corner is the answer: {answer} letters in common, in order. "
    f"The green cells are where {', '.join(most)} and {last} matched.",
    draw(best, (len(a), len(b)), done=matched),
)
