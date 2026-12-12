"""A still drawing: the two sums that name the diagonals of a board."""

from visuals import column, still, table

n, queen = 4, (1, 2)


def drawn(value, title):
    same = [(r, c) for r in range(n) for c in range(n) if value(r, c) == value(*queen)]
    board = table(
        [[value(r, c) for c in range(n)] for r in range(n)],
        rows=range(n),
        cols=range(n),
        open=same,
        now=queen,
    )
    return column(board, title=title)


def attacks(a, b):
    return abs(a[0] - b[0]) == abs(a[1] - b[1])


squares = [(r, c) for r in range(n) for c in range(n)]
for square in squares:
    (r, c), (qr, qc) = square, queen
    assert attacks(square, queen) == (r + c == qr + qc or r - c == qr - qc)
still(
    f"A queen in row {queen[0]}, column {queen[1]}, and the squares on its diagonals, in blue. On one "
    f"of them row + column is always {sum(queen)}, on the other row - column is always "
    f"{queen[0] - queen[1]}. So two numbers say which diagonals are taken.",
    drawn(lambda r, c: r + c, "row + column"),
    drawn(lambda r, c: r - c, "row - column"),
)
