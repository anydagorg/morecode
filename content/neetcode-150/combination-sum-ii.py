"""Combination Sum II: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 2, 5, 2, 1], 5],
    [[6, 6, 6, 6], 12],
    [[8, 9], 7],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[1], 1],
    [[1], 2],
    [[50], 30],
    [[30], 30],
    [[1] * 30, 30],
    [[50] * 100, 30],
]


def valid(candidates, target) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(candidates) <= 100
        and all(1 <= x <= 50 for x in candidates)
        and 1 <= target <= 30
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # One answer, but 100 choose 30 ways to form it without skipping repeats.
    yield [[1] * 100, 30]
    yield [[2] * 50 + [1] * 50, 30]
    # Ten copies each of 1 to 10: thousands of answers.
    tens = [v for v in range(1, 11) for _ in range(10)]
    rng.shuffle(tens)
    yield [tens, 30]
    yield [[rng.randint(1, 50) for _ in range(100)], 27]
