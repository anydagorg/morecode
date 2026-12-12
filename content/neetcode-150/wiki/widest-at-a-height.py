"""A still drawing: how far a rectangle as tall as one bar reaches."""

from visuals import array, column, still

heights = [1, 5, 4, 7, 6, 2]
i = 2
before = max(j for j in range(i) if heights[j] < heights[i])
after = min(j for j in range(i + 1, len(heights)) if heights[j] < heights[i])
width = after - before - 1
area = heights[i] * width


def widest(a, b):
    return min(heights[a:b]) * (b - a)


n = len(heights)
assert area == max(widest(a, b) for a in range(n) for b in range(a + 1, n + 1))
still(
    f"Bars of these heights. A rectangle as tall as the bar of {heights[i]}, in green, reaches until the first lower bar on "
    f"each side, in red. Here {width} bars fit, in the frame, so its area is {heights[i]} × {width} = {area}.",
    column(array(heights, (before + 1, after - 1), done=i, bad=[before, after])),
)
