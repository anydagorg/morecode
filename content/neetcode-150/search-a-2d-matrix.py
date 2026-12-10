"""Search a 2D Matrix: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[2, 4, 6], [9, 11, 15], [20, 25, 31]], 11],
    [[[2, 4, 6], [9, 11, 15], [20, 25, 31]], 7],
    [[[5]], 5],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[5]], -5],
    [[[-10000, 10000]], 10000],
    [[[-10000], [10000]], -10000],
    [[[1, 1, 1], [2, 2, 2]], 2],
    [[[1, 3], [5, 7]], 0],
    [[[1, 3], [5, 7]], 8],
]


def valid(matrix, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= len(matrix) <= 100 and 1 <= len(matrix[0]) <= 100):
        return False
    if any(len(row) != len(matrix[0]) for row in matrix):
        return False
    if not all(
        -(10**4) <= x <= 10**4 for x in [target, *(x for row in matrix for x in row)]
    ):
        return False
    rows_sorted = all(a <= b for row in matrix for a, b in zip(row, row[1:]))
    return rows_sorted and all(a[-1] < b[0] for a, b in zip(matrix, matrix[1:]))


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = sorted(rng.sample(range(-10_000, 10_001), 10_000))
    matrix = [values[i : i + 100] for i in range(0, 10_000, 100)]
    yield [matrix, values[-1]]
    yield [matrix, values[0]]
    yield [matrix, matrix[63][41]]
    yield [matrix, sorted(set(range(-10_000, 10_001)) - set(values))[5_000]]
    # One long row, and one long column.
    row = sorted(rng.sample(range(-10_000, 10_001), 100))
    yield [[row], row[88]]
    yield [[[x] for x in row], row[12]]
