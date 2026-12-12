"""Pacific Atlantic Water Flow: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[3, 3, 3], [3, 1, 3], [3, 3, 3]]],
    [[[1, 2, 3], [2, 3, 4]]],
    [[[7]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0]]],
    [[[5, 1, 4, 2]]],
    [[[5], [1], [4], [2]]],
    [[[0, 0], [0, 0]]],
    [[[100000, 0, 100000], [0, 100000, 0], [100000, 0, 100000]]],
    # Water has to go left, down and right again to get out.
    [[[9, 9, 9, 9], [9, 3, 4, 5], [9, 2, 9, 9], [9, 1, 0, 9], [9, 9, 0, 9]]],
]


def valid(heights) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(heights) <= 200
        and 1 <= len(heights[0]) <= 200
        and all(len(row) == len(heights[0]) for row in heights)
        and all(0 <= h <= 10**5 for row in heights for h in row)
    )


def spiral(rows, cols):
    """The cells of a grid from the top left corner inwards."""
    top, bottom, left, right = 0, rows - 1, 0, cols - 1
    while top <= bottom and left <= right:
        yield from ((top, c) for c in range(left, right + 1))
        yield from ((r, right) for r in range(top + 1, bottom + 1))
        if top < bottom and left < right:
            yield from ((bottom, c) for c in range(right - 1, left - 1, -1))
            yield from ((r, left) for r in range(bottom - 1, top, -1))
        top, bottom, left, right = top + 1, bottom - 1, left + 1, right - 1


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB.

    The answer is stored with the input, so the grids stay under 100 by 100.
    """
    # A flat island: every cell is in the answer and every search covers the whole grid.
    yield [[[4] * 90 for _ in range(90)]]
    # Heights that rise along a spiral: one long path from the middle out.
    grid = [[0] * 90 for _ in range(90)]
    for height, (r, c) in enumerate(spiral(90, 90)):
        grid[r][c] = height
    yield [grid]
    yield [[[rng.randint(0, 10**5) for _ in range(100)] for _ in range(100)]]
    # Rising toward the bottom right, with noise: large areas drain one way.
    yield [[[r + c + rng.randint(0, 3) for c in range(90)] for r in range(90)]]
