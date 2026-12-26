"""k-means: each point goes to its nearest center, then each center to the middle of its points."""

import math
import random

from visuals import play, plot, point, show

rng = random.Random(3)
middles = [(2, 7), (7, 8), (5, 2.5)]
dots = [
    (round(rng.gauss(x, 0.9), 2), round(rng.gauss(y, 0.9), 2)) for x, y in middles for _ in range(7)
]
NAMES = ("A", "B", "C")


def k_means(points, centers, rounds):
    groups = None
    show("Put 3 centers anywhere: the large shapes.", draw(points, centers, groups))
    for _ in range(rounds):
        groups = [nearest(p, centers) for p in points]
        show("Each point takes the shape of its **nearest** center.", draw(points, centers, groups))
        centers = [middle(points, groups, k) for k in range(len(centers))]
        show("Each center moves to the **middle** of its points.", draw(points, centers, groups))
    return centers


def nearest(p, centers):
    """The index of the center closest to `p`."""
    return min(range(len(centers)), key=lambda k: math.dist(p, centers[k]))


def middle(points, groups, k):
    """The mean of the points in group `k`."""
    mine = [p for p, g in zip(points, groups) if g == k]
    return (sum(x for x, _ in mine) / len(mine), sum(y for _, y in mine) / len(mine))


def draw(points, centers, groups):
    names = [None] * len(points) if groups is None else [NAMES[g] for g in groups]
    dots = [point(x, y, name) for (x, y), name in zip(points, names)]
    big = [point(x, y, NAMES[k], big=True) for k, (x, y) in enumerate(centers)]
    return plot(("x", 0, 10), ("y", 0, 10), points=dots + big, groups=NAMES, equal=True)


play(k_means, dots, [(3, 2), (4, 5), (8, 4)], 2)
