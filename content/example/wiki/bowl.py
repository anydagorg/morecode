"""Gradient descent seen from above: the cost of a line's slope and start is a bowl of rings."""

import random

from visuals import level, line, plot, point, step

rng = random.Random(4)
sizes = [1, 2, 3, 4, 5, 6, 7, 8, 9]
prices = [round(1.5 + 0.8 * x + rng.uniform(-1.2, 1.2), 1) for x in sizes]


def cost(w, b):
    """The mean squared gap of the line w·x + b to the points."""
    return sum((w * x + b - y) ** 2 for x, y in zip(sizes, prices)) / len(sizes)


def slope(w, b):
    gw = sum(2 * (w * x + b - y) * x for x, y in zip(sizes, prices)) / len(sizes)
    gb = sum(2 * (w * x + b - y) for x, y in zip(sizes, prices)) / len(sizes)
    return gw, gb


# The bottom of the bowl, where both slopes are 0.
n, sx, sy = len(sizes), sum(sizes), sum(prices)
sxx, sxy = sum(x * x for x in sizes), sum(x * y for x, y in zip(sizes, prices))
best_w = (n * sxy - sx * sy) / (n * sxx - sx * sx)
best_b = (sy - best_w * sx) / n
rings = [level(cost, height, (best_w, best_b)) for height in (0.3, 1, 2, 4)]

w, b, rate, path = 1.8, -3.5, 0.025, []
shown = {
    0: "Start anywhere on the bowl: here a line too steep, with a cost of",
    1: "One step goes downhill, across the rings. The cost is",
    10: "The steps follow the bowl's steep side first. After 10 the cost is",
    60: "Then they turn along its long valley. After 60 the cost is",
    400: "After 400 steps it is near the bottom, the best line. The cost is",
}
for count in range(401):
    path.append((w, b))
    if count in shown:
        ball = point(w, b, label="w, b", mark="now")
        trail = [line(path)] if len(path) > 1 else []
        picture = plot(("w", 0, 2), ("b", -4, 5), points=[ball], lines=rings + trail)
        step(f"{shown[count]} **{cost(w, b):.2f}**.", picture)
    gw, gb = slope(w, b)
    w, b = w - rate * gw, b - rate * gb
