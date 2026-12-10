"""Car Fleet: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [20, [2, 14, 8], [6, 2, 3]],
    [10, [0, 4], [2, 1]],
    [30, [20, 10, 0], [5, 5, 5]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, [0], [1]],
    [10**6, [0], [10**6]],
    [10**6, [10**6 - 1], [1]],
    # They meet exactly at the target.
    [10, [6, 8], [2, 1]],
    # Equal and nearly equal arrival times, where rounding could matter.
    [10**6, [0, 1], [10**6, 999_999]],
    [10**6, [0, 1], [999_999, 999_998]],
    [10**6, [0, 1], [10**6, 10**6]],
    [10**6, [1, 0], [999_998, 999_999]],
    # A car held up by a fleet, not by the car just ahead of it.
    [20, [0, 5, 10], [3, 5, 1]],
]


def valid(target, position, speed) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= target <= 10**6
        and 1 <= len(position) <= 10**5
        and len(speed) == len(position)
        and all(0 <= p < target for p in position)
        and len(set(position)) == len(position)
        and all(1 <= s <= 10**6 for s in speed)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 7000
    target = 10**6
    yield [
        target,
        rng.sample(range(target), n),
        [rng.randint(1, 10**6) for _ in range(n)],
    ]
    yield [
        target,
        rng.sample(range(target), n),
        [rng.randint(1, 100) for _ in range(n)],
    ]
    n = 8000
    position = rng.sample(range(n), n)
    # Nobody catches anybody: as many fleets as cars.
    yield [n, position, [1] * n]
    # Everybody ends up behind the slow car at the front.
    yield [target, position, [1 if p == n - 1 else 10**6 for p in position]]
