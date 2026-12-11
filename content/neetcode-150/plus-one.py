"""Plus One: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[4, 0, 7]],
    [[5, 9, 9]],
    [[9, 9]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[0]],
    [[9]],
    [[1, 0, 0, 0]],
    [[8, 9, 9, 9]],
]


def valid(digits) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(digits) <= 100
        and all(0 <= d <= 9 for d in digits)
        and (len(digits) == 1 or digits[0] != 0)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[9] * 100]
    yield [[rng.randint(1, 9)] + [rng.randint(0, 9) for _ in range(99)]]
    yield [[1] + [9] * 99]
