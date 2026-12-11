"""Best Time to Buy and Sell Stock with Cooldown: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[2, 6, 7, 1, 5]],
    [[3, 8, 2, 9]],
    [[9, 7, 4, 1]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[0, 1000]],
    [[1000, 0]],
    [[5, 5, 5, 5, 5]],
    # The rest day decides between two short trades and one long one.
    [[1, 4, 2, 7]],
    [[1, 2, 3, 4, 5, 6]],
]


def valid(prices) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(prices) <= 5000 and all(0 <= p <= 1000 for p in prices)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[rng.randint(0, 1000) for _ in range(5000)]]
    # Every other day is a perfect trade, but the rest day forbids taking them all.
    yield [[0, 1000] * 2500]
    yield [[i % 1001 for i in range(5000)]]
