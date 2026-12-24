"""A still drawing: turning bits around, stopped when `x` is 0 and through the whole width."""

from visuals import column, still, table

WIDTH, start = 6, 13


def bits(x):
    return [x >> i & 1 for i in reversed(range(WIDTH))]


def turned(stop_early):
    x, result, rounds = start, 0, 0
    while x if stop_early else rounds < WIDTH:
        result = result << 1 | x & 1
        x >>= 1
        rounds += 1
    return result, rounds


early, few = turned(True)
right, all_of_them = turned(False)
assert (early, few, right, all_of_them) == (11, 4, 44, 6)
assert bits(right) == bits(start)[::-1]


def draw(result, **state):
    return table(
        [bits(start), bits(result)], [start, result], [2**i for i in reversed(range(WIDTH))], **state
    )


zeros = WIDTH - few
still(
    f"The six bits of {start}, turned around. Its two zeros in front belong at the end.",
    column(
        draw(early, bad=[(1, i) for i in range(zeros)]),
        title="Stop when x is 0",
        note=f"{few} rounds: the zeros are still in front.",
    ),
    column(
        draw(right, done=[(1, i) for i in range(WIDTH - zeros, WIDTH)]),
        title="Go through the whole width",
        note=f"{all_of_them} rounds: the zeros moved too.",
    ),
)
