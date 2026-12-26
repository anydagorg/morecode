"""A still drawing: the row of the first start reads rows below it, so it comes last."""

from visuals import column, still, table

nums = [2, 3, 5, 1]
n, b = len(nums), [1, *nums, 1]
one, two = (2, 2), (1, 2)  # the range of 3 alone, and the one from 2 to 3


def fill(starts):
    """Every range up to the one from 2 to 3, taking the starts in this order."""
    best = {}
    for i in starts:
        for j in range(i, n + 1):
            best[i, j] = max(
                best.get((i, k - 1), 0) + b[i - 1] * b[k] * b[j + 1] + best.get((k + 1, j), 0)
                for k in range(i, j + 1)
            )
            if (i, j) == two:
                return best


def draw(starts, mark):
    starts = list(starts)
    best = fill(starts)

    def place(of):
        return (starts.index(of[0]), of[1] - 1)

    return table(
        [[best.get((i, j)) for j in range(1, n + 1)] for i in starts],
        [nums[i - 1] for i in starts],
        nums,
        now=place(two),
        **{mark: place(one)},
    )


down, up = range(1, n + 1), range(n, 0, -1)
assert one not in fill(down) and fill(down)[two] == 21
assert fill(up)[one] == 30 and fill(up)[two] == 40

still(
    "A row is where a range starts. The range from 2 to 3 reads the one of 3 alone, which starts later.",
    column(draw(down, "bad"), title="First start first", note="It is still empty: 21 is too low."),
    column(draw(up, "done"), title="Last start first", note="It is ready: 40 is right."),
)
