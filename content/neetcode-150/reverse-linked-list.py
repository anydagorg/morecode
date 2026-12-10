"""Reverse Linked List: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[7, 3, 9, 4]],
    [[-2, 6]],
    [[]],
]

CASES = [
    [[0]],
    [[-5000, 5000]],
    [[4, 4, 4, 4, 4]],
    [[1, 2, 3, 2, 1]],
]

SKIP = {
    "openleetcode": "its reverseList takes and returns a plain list of values, not ListNode",
}


def valid(head) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return len(head) <= 5000 and all(-5000 <= x <= 5000 for x in head)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield [[rng.randint(-5000, 5000) for _ in range(5000)]]
