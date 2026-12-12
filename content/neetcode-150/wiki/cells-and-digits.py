"""A still drawing: where a cell goes in a quarter turn, and what a digit is worth."""

from visuals import column, row, still, table

grid = ["abc", "def", "ghi"]
n = len(grid)
turned = [[""] * n for _ in range(n)]
for r in range(n):
    for c in range(n):
        turned[c][n - 1 - r] = grid[r][c]
assert turned == [list(line) for line in zip(*grid[::-1], strict=True)]

number = 4072
digits = [int(d) for d in str(number)]
worth = [10**i for i in reversed(range(len(digits)))]
assert sum(d * w for d, w in zip(digits, worth, strict=True)) == number
still(
    f"In a quarter turn the first row, in blue, becomes the last column. And {number} is 4 thousands, no hundreds, 7 tens "
    "and 2 ones.",
    column(table(grid, range(n), range(n), open=[(0, c) for c in range(n)]), title="A matrix"),
    column(table(turned, range(n), range(n), open=[(r, n - 1) for r in range(n)]), title="The same, turned"),
    column(row(digits, "digit", "worth", names=worth), title="A number"),
)
