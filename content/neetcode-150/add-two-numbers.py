"""Add Two Numbers: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 1, 6], [5, 9, 2]],
    [[8, 6], [5, 4, 9]],
    [[0], [0]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [[5], [5]],
    [[0], [7, 3]],
    [[1], [9, 9, 9, 9]],
    [[9] * 100, [1]],
    [[0] * 99 + [1], [0]],
]

SKIP = {"openleetcode": "takes and returns plain lists of digits, not ListNode"}


def valid(l1, l2) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return all(
        1 <= len(digits) <= 100
        and all(0 <= d <= 9 for d in digits)
        and (len(digits) == 1 or digits[-1] != 0)
        for digits in (l1, l2)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def number():
        return [rng.randint(0, 9) for _ in range(99)] + [rng.randint(1, 9)]

    yield [number(), number()]
    # A carry through every position.
    yield [[9] * 100, [9] * 100]
    # Far past 64 bits on one side only.
    yield [number(), [3]]
