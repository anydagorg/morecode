"""Daily Temperatures: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[64, 68, 66, 66, 71, 60]],
    [[90, 80, 70]],
    [[50, 50, 50, 51]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[30]],
    [[100]],
    [[30, 100]],
    [[100, 30]],
    [[75, 75, 75, 75]],
    # Every day waits for the last one.
    [[80, 70, 60, 50, 40, 90]],
    [[30, 100, 30, 100, 30]],
]


def valid(temperatures) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(temperatures) <= 10**5 and all(30 <= t <= 100 for t in temperatures)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 16_000
    yield [[rng.randint(30, 100) for _ in range(n)]]
    # No day, or only the last one, is warmer: a forward scan reads to the end every time.
    yield [[50] * n]
    yield [[50] * (10_000 - 1) + [51]]
    yield [
        sorted((rng.randint(30, 99) for _ in range(10_000 - 1)), reverse=True) + [100]
    ]
