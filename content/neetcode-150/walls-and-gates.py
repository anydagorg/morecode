"""Walls and Gates: the inputs of its cases (scripts/content/build_cases.py)."""

EMPTY = 2**31 - 1

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[EMPTY, EMPTY, 0], [EMPTY, -1, EMPTY], [0, EMPTY, EMPTY]]],
    [[[0, -1, EMPTY]]],
    [[[0, EMPTY, EMPTY, EMPTY]]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[[0]]],
    [[[EMPTY]]],
    [[[-1, -1], [-1, -1]]],
    [[[0, 0], [0, 0]]],
    [[[EMPTY, EMPTY], [EMPTY, EMPTY]]],
    [[[EMPTY], [EMPTY], [0], [EMPTY]]],
]


def valid(rooms) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(rooms) <= 250
        and 1 <= len(rooms[0]) <= 250
        and all(len(row) == len(rooms[0]) for row in rooms)
        and all(x in (-1, 0, EMPTY) for row in rooms for x in row)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # An unvisited room is eleven digits, so about 7,000 cells fit in a case.
    n = 80
    one_gate = [[EMPTY] * n for _ in range(n)]
    one_gate[0][0] = 0
    yield [one_gate]
    # One winding corridor with the gate at one end: distances in the thousands.
    maze = [
        [
            EMPTY if r % 2 == 0 or c == (n - 1 if r % 4 == 1 else 0) else -1
            for c in range(n)
        ]
        for r in range(n)
    ]
    maze[0][0] = 0
    yield [maze]
    yield [
        [
            [rng.choices([-1, 0, EMPTY], [25, 1, 74])[0] for _ in range(n)]
            for _ in range(n)
        ]
    ]
    # Rows at the full width allowed.
    yield [
        [
            [rng.choices([-1, 0, EMPTY], [20, 2, 78])[0] for _ in range(250)]
            for _ in range(24)
        ]
    ]
