"""A line fitted to points by gradient descent: the gaps between them and the line shrink."""

import random

from visuals import line, plot, point, step

rng = random.Random(4)
sizes = [1, 2, 3, 4, 5, 6, 7, 8, 9]
prices = [round(1.5 + 0.8 * x + rng.uniform(-1.2, 1.2), 1) for x in sizes]


def cost(w, b):
    """The mean of the squared gaps."""
    return sum((w * x + b - y) ** 2 for x, y in zip(sizes, prices)) / len(sizes)


def picture(w, b):
    gaps = [line([(x, y), (x, w * x + b)], dashed=True) for x, y in zip(sizes, prices)]
    return plot(
        ("size", 0, 10),
        ("price", 0, 10),
        points=[point(x, y) for x, y in zip(sizes, prices)],
        lines=[*gaps, line(lambda x: w * x + b, name="ŷ", mark="now")],
    )


w, b, rate = 0.0, 5.0, 0.025
shown = {
    0: "The line ŷ starts flat, and the dashed gaps to the points are long.",
    1: "One step down the slope of the cost tilts it.",
    30: "After 30 steps it has turned further.",
    400: "After 400 steps it runs through the points, and the gaps are short.",
}
for n in range(401):
    if n in shown:
        step(f"{shown[n]} The mean squared gap is **{cost(w, b):.2f}**.", picture(w, b))
    gw = sum(2 * (w * x + b - y) * x for x, y in zip(sizes, prices)) / len(sizes)
    gb = sum(2 * (w * x + b - y) for x, y in zip(sizes, prices)) / len(sizes)
    w, b = w - rate * gw, b - rate * gb
