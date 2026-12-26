"""The mean squared error of each slope, each with its best bias: one slope is lowest, all others cost more."""

from visuals import line, plot, point, step

AGES = [1, 2, 2, 3, 4, 5, 6, 7, 9, 11]  # years, x
PRICES = [570, 530, 475, 570, 515, 405, 430, 325, 215, 115]  # euros they sold for, y
N = len(AGES)
MEAN_X, MEAN_Y = sum(AGES) / N, sum(PRICES) / N
assert (MEAN_X, MEAN_Y) == (5, 415)


def mse(w, b):
    return sum((w * x + b - y) ** 2 for x, y in zip(AGES, PRICES)) / N


def best_bias(w):
    """For a slope w, the bias with the smallest error puts the line through the averages."""
    return MEAN_Y - w * MEAN_X


def loss(w):
    return mse(w, best_bias(w))


# The lowest point, worked out, and checked against every slope in steps of €0.10.
lowest = min((round(-90 + i / 10, 1) for i in range(901)), key=loss)
assert lowest == -45 and [best_bias(w) for w in (-35, -45, -55)] == [590, 640, 690]
assert all(loss(-45) < loss(w) for w in (-90, -60, -50, -46, -44, -40, -30, 0))
assert [loss(w) for w in (0, -35, -45, -55)] == [21_330, 2_850, 1_890, 2_850]


def picture(w, mark="now"):
    curve = line(loss)
    return plot(("slope w (€ a year)", -90, 0), ("mean squared error", 0, 24_000), points=[point(w, loss(w), label=f"w = {w}".replace("-", "−"), mark=mark)], lines=[curve])


step("Each slope w is tried with its best bias b. The flat line, w = 0, has a mean squared error of **21,330**.", picture(0))
step("w = −35, the tilted line ŷ = 590 − 35x: **2,850**.", picture(-35))
step("w = −45, the line ŷ = 640 − 45x: **1,890**, the lowest of all.", picture(-45))
step("w = −55 goes past it, and the error grows again: **2,850**, as much as −35.", picture(-55))
step("The best line is at the bottom: **ŷ = 640 − 45x**. Every other slope costs more.", picture(-45, mark="done"))
