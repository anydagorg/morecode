"""Generate Parentheses: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [2],
    [1],
    [3],
]

# There are only eight inputs, so ours are all of them (large() has the last) and none is imported.
CASES = [[4], [5], [6], [7]]
LIMIT = 0


def valid(n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= n <= 8


def large(rng):
    """The largest n the constraints allow."""
    yield [8]
