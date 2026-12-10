"""Coin Change: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[1, 5, 6, 9], 11],
    [[4, 6], 9],
    [[7, 3], 0],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1], 0],
    [[1], 1],
    [[2], 1],
    [[2147483647], 2],
    [[2147483647], 10000],
    [[1, 2147483647], 10000],
    [[10000], 10000],
    # Greedy picks 25 and gets stuck.
    [[25, 10], 30],
]


def valid(coins, amount) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(coins) <= 12
        and all(1 <= c <= 2**31 - 1 for c in coins)
        and len(set(coins)) == len(coins)
        and 0 <= amount <= 10**4
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[1], 10000]
    yield [[186, 419, 83, 408], 9999]
    yield [[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], 9999]
    yield [rng.sample(range(1, 60), 12), 10000]
    yield [rng.sample(range(300, 1500), 12), 10000]
    yield [[411, 412, 413, 414, 415, 416, 417, 418, 419, 420, 421, 422], 9864]
