"""Ten city bikes sold on Cranklet, by age and price, and the least-squares line through them."""

from visuals import column, line, plot, point, still

AGES = [1, 2, 2, 3, 4, 5, 6, 7, 9, 11]  # years, x
PRICES = [570, 530, 475, 570, 515, 405, 430, 325, 215, 115]  # euros they sold for, y


def least_squares(xs, ys):
    """The weight and the bias of the line with the smallest mean squared error."""
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    w = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    return w, my - w * mx


w, b = least_squares(AGES, PRICES)
assert (w, b) == (-45, 640)

still(
    "Ten city bikes sold on Cranklet, by age and price. The line ŷ = 640 − 45x runs through the middle of them: €45 less for each year.",
    column(
        plot(
            ("age (years)", 0, 12),
            ("price (€)", 0, 800),
            points=[point(x, y) for x, y in zip(AGES, PRICES)],
            lines=[line(lambda x: w * x + b, name="ŷ", mark="now")],
        )
    ),
)
