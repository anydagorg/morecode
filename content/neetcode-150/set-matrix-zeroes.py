"""Set Matrix Zeroes: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[5, 2, 8], [4, 0, 1], [9, 6, 3]]],
    [[[0, 7, 3, 4], [2, 5, 6, 0], [8, 1, 9, 2]]],
    [[[3, -1], [4, 2]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0]]],
    [[[7]]],
    [[[1, 0, 3]]],
    [[[1], [0], [3]]],
    # A zero only in the first row, only in the first column, and only in the corner.
    [[[1, 0, 1], [1, 1, 1], [1, 1, 1]]],
    [[[1, 1, 1], [0, 1, 1], [1, 1, 1]]],
    [[[0, 1, 1], [1, 1, 1], [1, 1, 1]]],
    [[[1, 1, 1], [1, 1, 1], [1, 1, 0]]],
    [[[-(2**31), 2**31 - 1], [2**31 - 1, 0]]],
]


def valid(matrix) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(matrix) <= 200
        and 1 <= len(matrix[0]) <= 200
        and all(len(row) == len(matrix[0]) for row in matrix)
        and all(-(2**31) <= x <= 2**31 - 1 for row in matrix for x in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def grid(m, n, zeros):
        matrix = [[rng.randint(1, 99) for _ in range(n)] for _ in range(m)]
        for _ in range(zeros):
            matrix[rng.randrange(m)][rng.randrange(n)] = 0
        return matrix

    # A few zeros, so most of the grid survives. 200 x 200 would not fit in a case file.
    yield [grid(100, 100, 12)]
    yield [grid(200, 50, 5)]
    yield [grid(50, 200, 5)]
    # Only the last cell is zero.
    matrix = grid(100, 100, 0)
    matrix[-1][-1] = 0
    yield [matrix]
