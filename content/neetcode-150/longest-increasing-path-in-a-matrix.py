"""Longest Increasing Path in a Matrix: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[7, 1, 2], [6, 5, 3], [8, 9, 4]]],
    [[[1, 2, 3], [8, 9, 4], [7, 6, 5]]],
    [[[5, 5], [5, 5]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0]]],
    [[[2**31 - 1]]],
    [[[0, 2**31 - 1]]],
    # One row and one column, as long as the constraints allow.
    [[list(range(200))]],
    [[[v] for v in range(200, 0, -1)]],
]


def valid(matrix) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(matrix) <= 200
        and 1 <= len(matrix[0]) <= 200
        and all(len(row) == len(matrix[0]) for row in matrix)
        and all(0 <= v <= 2**31 - 1 for row in matrix for v in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The full 200 x 200, with one-digit values to stay under the size cap.
    yield [[[rng.randint(0, 9) for _ in range(200)] for _ in range(200)]]
    # Every step down or right goes up: exponentially many walks without memoisation.
    yield [[[r + c for c in range(150)] for r in range(150)]]
    # A snake: one walk through all 3,000 cells.
    yield [
        [
            [100 * r + (c if r % 2 == 0 else 99 - c) for c in range(100)]
            for r in range(30)
        ]
    ]
    yield [[[7] * 200 for _ in range(200)]]
