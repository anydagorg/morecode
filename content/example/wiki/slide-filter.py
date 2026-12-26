"""A 3 × 3 filter slides over a 6 × 6 image and writes one number at each place."""

from visuals import grid, matrix, play, show

# A bright bar two pixels wide, in a dark image.
IMAGE = [[0, 0, 9, 9, 0, 0] for _ in range(6)]
# Positive on the left, negative on the right: it reads where the picture gets darker.
FILTER = [[1, 0, -1] for _ in range(3)]
# The numbers it can write run from -27 to 27, so every step shades them the same way.
MOST = 27


def picture(image, kernel, out, at):
    window = None if at is None else (*at, 3, 3)
    return matrix(
        grid(image, "image", window=window, scale=(0, 9)),
        grid(kernel, "filter", scale=(-1, 1), key=True),
        grid(out, "output", scale=(-MOST, MOST), now=at, key=True),
        signs="×=",
    )


def slide(image, kernel):
    size = len(kernel)
    n = len(image) - size + 1
    out = [[None] * n for _ in range(n)]
    show(
        "The output has nothing written yet: its cells are hidden until the filter gets to them.",
        picture(image, kernel, out, None),
    )
    for i in range(n):
        for j in range(n):
            total = 0
            for a in range(size):
                for b in range(size):
                    total += image[i + a][j + b] * kernel[a][b]
            out[i][j] = total
            show(
                f"At row {i + 1}, column {j + 1}: multiply what is under the window by the filter, "
                f"and add. The sum, **{total}**, goes to the output.",
                picture(image, kernel, out, (i, j)),
                sum=total,
            )
    return out


result = play(slide, IMAGE, FILTER)
show(
    "Where the image turns from dark to bright the output is **-27**, where it turns back it is "
    "**27**, and over flat parts it is 0.",
    picture(IMAGE, FILTER, result, None),
)
