"""Best Time to Buy and Sell Stock: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[8, 2, 6, 4, 9, 3]],
    [[9, 7, 5, 2, 1]],
    [[5, 9, 1, 3]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[5]],
    [[0, 10_000]],
    [[10_000, 0]],
    [[3, 3, 3, 3]],
    [[1, 2, 3, 4, 5]],
    # A lower low later on, with a smaller rise after it.
    [[4, 11, 2, 7]],
]


def valid(prices) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(prices) <= 10**5 and all(0 <= p <= 10**4 for p in prices)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The price only falls: no day can be ruled out early.
    yield [[10_000 - i // 2 for i in range(20_000)]]
    # The highest price comes first and the lowest last, so max - min is wrong.
    yield [[10_000] + rng.choices(range(2_000, 8_000), k=19_998) + [0]]
    yield [rng.choices(range(10_001), k=20_000)]
