"""Swim in Rising Water: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[3, 2], [0, 1]]],
    [[[0, 6, 7], [1, 8, 5], [2, 3, 4]]],
    [[[0]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    # The highest cell is the start, then the finish.
    [[[3, 0], [1, 2]]],
    [[[0, 1], [2, 3]]],
    # The best route has to go up and to the left.
    [
        [
            [0, 1, 2, 3, 4],
            [20, 21, 22, 23, 5],
            [10, 9, 8, 7, 6],
            [11, 19, 18, 17, 16],
            [12, 13, 14, 15, 24],
        ]
    ],
]


def valid(grid) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    n = len(grid)
    if not 1 <= n <= 50 or not all(len(row) == n for row in grid):
        return False
    # Different heights in 0 .. n*n-1: a permutation.
    return sorted(v for row in grid for v in row) == list(range(n * n))


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 50
    heights = list(range(n * n))
    rng.shuffle(heights)
    yield [[heights[r * n : (r + 1) * n] for r in range(n)]]
    # A winding corridor of low cells between high walls: the route is very long.
    corridor, walls = [], []
    for r in range(n):
        for c in range(n):
            # Every other row is open; the rows between have one gap, on alternate sides.
            if r % 2 == 0 or r == n - 1 or c == (n - 1 if r % 4 == 1 else 0):
                corridor.append((r, c))
            else:
                walls.append((r, c))
    corridor.sort(key=lambda p: (p[0], p[1] if p[0] % 4 in (0, 1) else -p[1]))
    grid = [[0] * n for _ in range(n)]
    for height, (r, c) in enumerate(corridor + walls):
        grid[r][c] = height
    yield [grid]
    # Heights fall towards the finish, so the start decides.
    yield [[[n * n - 1 - (r * n + c) for c in range(n)] for r in range(n)]]
