"""A still drawing: three ways to join two numbers, bit by bit."""

from visuals import column, still, table

a, b, width = 12, 10, 4


def bits(x):
    return [x >> i & 1 for i in reversed(range(width))]


def joined(name, result):
    cells = [bits(a), bits(b), bits(result)]
    return table(
        cells,
        [a, b, name],
        [2**i for i in reversed(range(width))],
        done=[(2, i) for i, bit in enumerate(cells[2]) if bit],
    )


assert (a & b, a | b, a ^ b) == (8, 14, 6)
still(
    f"{a} is 8 + 4 and {b} is 8 + 2. Each column is worked out by itself. `&` keeps what both have, `|` what at least one "
    "has, `^` what only one of them has.",
    column(joined("&", a & b), title=f"{a} & {b} = {a & b}"),
    column(joined("|", a | b), title=f"{a} | {b} = {a | b}"),
    column(joined("^", a ^ b), title=f"{a} ^ {b} = {a ^ b}"),
)
