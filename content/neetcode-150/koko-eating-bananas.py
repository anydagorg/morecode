"""Koko Eating Bananas: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 9, 14], 6],
    [[8, 20, 3, 12], 4],
    [[10, 10, 10], 100],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1], 1],
    [[10**9], 1],
    [[10**9], 10**9],
    [[10**9], 2],
    [[10**9, 10**9], 3],
    [[7, 7, 7, 7], 7],
    [[1, 1, 1, 10**9], 10**9],
]


def valid(piles, h) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(piles) <= 10**4
        and len(piles) <= h <= 10**9
        and all(1 <= x <= 10**9 for x in piles)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    piles = [rng.randint(1, 10**9) for _ in range(10_000)]
    yield [piles, 10_000]
    yield [piles, 15_000]
    yield [piles, 10**9]
    # A large answer that trying the speeds one by one cannot reach in time.
    yield [[10**9] * 10_000, 20_000]
