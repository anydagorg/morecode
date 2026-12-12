"""Reorder List: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[10, 20, 30, 40]],
    [[1, 2, 3, 4, 5, 6, 7]],
    [[8]],
]

CASES = [
    [[1, 2]],
    [[1, 2, 3]],
    [[1000, 1000, 1000, 1000, 1000]],
    [[1, 1000, 1, 1000, 1, 1000]],
]


def valid(head) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(head) <= 5 * 10**4 and all(1 <= x <= 1000 for x in head)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # 10,000 nodes each way: finding every next-from-the-back node by walking is O(n²).
    yield [[rng.randint(1, 1000) for _ in range(10_000)]]
    yield [[rng.randint(1, 1000) for _ in range(9_999)]]
