"""A still drawing: the two techniques, a matrix that turns and a number taken apart."""

from visuals import column, row, still, table

grid = ["abc", "def", "ghi"]
n = len(grid)
turned = [[""] * n for _ in range(n)]
for r in range(n):
    for c in range(n):
        turned[c][n - 1 - r] = grid[r][c]
assert turned == [list(line) for line in zip(*grid[::-1], strict=True)]
assert [turned[r][n - 1] for r in range(n)] == list(grid[0]), "the first row is the last column"

number = 4072
digits = [int(d) for d in str(number)]
worth = [10**i for i in reversed(range(len(digits)))]
assert sum(d * w for d, w in zip(digits, worth, strict=True)) == number

base, exponent = 3, 11
powers = [1, 2, 4, 8]
values = [base**p for p in powers]
taken = [i for i, p in enumerate(powers) if exponent & p]
assert sum(powers[i] for i in taken) == exponent and [powers[i] for i in taken] == [1, 2, 8]

still(
    "Is it about where a cell goes, or about the parts of a number?",
    column(
        table(grid, range(n), range(n), open=[(0, c) for c in range(n)]),
        table(turned, range(n), range(n), open=[(r, n - 1) for r in range(n)]),
        title="Matrices in place",
        note="The first row becomes the last column.",
    ),
    column(
        row(digits, "digit", "worth", names=worth),
        row(values, "value", "power", names=powers, open=taken),
        title="Digits and powers",
        note=f"{base} to the power {exponent} needs the powers 1, 2 and 8.",
    ),
)
