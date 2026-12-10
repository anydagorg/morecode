"""Spiral Matrix: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[2, 4, 6], [8, 10, 12], [14, 16, 18]]],
    [[[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16]]],
    [[[7, -3, 0, 5]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[-100]]],
    [[[1], [2], [3], [4]]],
    [[[1, 2], [3, 4]]],
    [[[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15]]],
    [[[1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15]]],
    [[[5, 5, 5], [5, 5, 5]]],
]


def valid(matrix) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(matrix) <= 10
        and 1 <= len(matrix[0]) <= 10
        and all(len(row) == len(matrix[0]) for row in matrix)
        and all(-100 <= x <= 100 for row in matrix for x in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    for m, n in ((10, 10), (10, 9), (9, 10), (10, 1), (1, 10), (10, 2), (2, 10)):
        yield [[[rng.randint(-100, 100) for _ in range(n)] for _ in range(m)]]
