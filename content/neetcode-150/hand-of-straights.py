"""Hand of Straights: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[11, 4, 10, 5, 3, 12], 3],
    [[1, 2, 2, 3, 3, 5], 3],
    [[7, 7, 7], 1],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0], 1],
    [[10**9], 1],
    [[0, 1], 2],
    [[0, 2], 2],
    [[5, 5, 5, 5], 2],
    [[10**9 - 2, 10**9, 10**9 - 1], 3],
    # The size does not divide the number of cards.
    [[1, 2, 3, 4], 3],
    # Overlapping piles.
    [[1, 2, 2, 3, 3, 3, 4, 4, 5], 3],
]


def valid(hand, groupSize) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(hand) <= 10**4
        and all(0 <= x <= 10**9 for x in hand)
        and 1 <= groupSize <= len(hand)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 10_000
    # One pile holding every card.
    run = list(range(10**9 - n + 1, 10**9 + 1))
    rng.shuffle(run)
    yield [run, n]
    # Many overlapping piles.
    hand = [x for start in range(n // 100) for x in range(start * 3, start * 3 + 100)]
    rng.shuffle(hand)
    yield [hand, 100]
    # The same with one card changed, so only a late pile fails.
    broken = hand[:]
    broken[broken.index(max(broken))] = 10**9
    yield [broken, 100]
