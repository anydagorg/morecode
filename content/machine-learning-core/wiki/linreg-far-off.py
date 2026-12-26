"""One bike far off: the line of least squared error tilts towards it, the line of least absolute error hardly moves."""

from itertools import combinations

from visuals import column, line, plot, point, still

AGES = [1, 2, 2, 3, 4, 5, 6, 7, 9, 11]  # years, x
PRICES = [570, 530, 475, 570, 515, 405, 430, 325, 215, 115]  # euros they sold for, y
FAR = (10, 760)  # a 10-year-old frame that collectors look for
ages, prices = AGES + [FAR[0]], PRICES + [FAR[1]]


def least_squares(xs, ys):
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    w = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    return w, my - w * mx


def least_absolute(xs, ys):
    """The line with the smallest mean absolute error. One such line runs through two of the points,
    so trying every line through two of them finds it."""
    lines = []
    for (x1, y1), (x2, y2) in combinations(zip(xs, ys), 2):
        if x1 != x2:
            w = (y2 - y1) / (x2 - x1)
            lines.append((w, y1 - w * x1))
    return min(lines, key=lambda wb: sum(abs(wb[0] * x + wb[1] - y) for x, y in zip(xs, ys)))


assert least_squares(AGES, PRICES) == (-45, 640)
sq, ab = least_squares(ages, prices), least_absolute(ages, prices)
assert round(sq[0]) == -23 and round(sq[1]) == 573
assert round(ab[0]) == -41 and round(ab[1]) == 612
# Without the far bike, the absolute error's line is near the old one too.
assert abs(least_absolute(AGES, PRICES)[0] + 45) < 5



def drawn(w, b, title):
    """The eleven bikes, the line, and the gap between the line and the far bike."""
    return column(
        plot(
            ("age (years)", 0, 12),
            ("price (€)", 0, 800),
            points=[point(x, y) for x, y in zip(AGES, PRICES)] + [point(*FAR, label="€760", mark="now")],
            lines=[line(lambda x: w * x + b, name="ŷ", mark="now"), line([FAR, (FAR[0], w * FAR[0] + b)], dashed=True)],
        ),
        title=title,
        note=f"ŷ = {round(b)} − {-round(w)}x",
    )


still(
    "One more bike: 10 years old, sold for €760. With the squared error, the line tilts to −€23 a year to come near it. With the absolute error, it stays at −€41.",
    drawn(*sq, "Squared error"),
    drawn(*ab, "Absolute error"),
)
