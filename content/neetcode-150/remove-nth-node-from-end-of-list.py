"""Remove Nth Node From End of List: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 8, 13, 21, 34], 4],
    [[6, 7, 9], 3],
    [[4], 1],
]

CASES = [
    [[1, 2], 1],
    [[1, 2], 2],
    [[0, 0, 0, 0], 2],
    [[100] * 30, 30],
]

SKIP = {
    "openleetcode": "its removeNthFromEnd takes and returns a plain list of values, not ListNode",
}


def valid(head, n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(head) <= 30
        and all(0 <= x <= 100 for x in head)
        and 1 <= n <= len(head)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = [rng.randint(0, 100) for _ in range(30)]
    for n in (1, 15, 30):
        yield [values, n]
