"""A still drawing: the same loop upwards and downwards, in a table of one row."""

from visuals import column, row, still


def fill(order, limit, size):
    """Which totals one item of `size` can make, with the cells each one read."""
    can = [1] + [0] * limit
    reads = []
    for total in order:
        if can[total - size]:
            can[total] = 1
            reads.append((total - size, total))
    return can, reads


limit, size = 7, 3
totals = range(size, limit + 1)
up, up_reads = fill(totals, limit, size)
down, down_reads = fill(reversed(totals), limit, size)
assert [t for t in range(limit + 1) if up[t]] == [0, 3, 6]
assert [t for t in range(limit + 1) if down[t]] == [0, 3]


def draw(can, reads, mark):
    cells = ["yes" if x else "no" for x in can]
    return row(cells, "can be made", "total", arrows=[(a, b, "+3", mark) for a, b in reads], done=[t for _, t in reads])


still(
    f"One item of {size}, in one row. Upwards, 6 reads the new 3, so the item counts twice. Downwards, 6 was "
    "done before 3 was filled in.",
    column(draw(up, up_reads, "done"), title="Small to large: use it again"),
    column(draw(down, down_reads, "done"), title="Large to small: use it once"),
)
