"""Unique Paths: the inputs of its cases (scripts/content/build_cases.py)."""

from math import comb

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [2, 4],
    [4, 4],
    [1, 9],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [1, 1],
    [9, 1],
    [2, 2],
    [100, 1],
    [1, 100],
    [2, 100],
    [100, 2],
]


def valid(m, n) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= m <= 100 and 1 <= n <= 100 and comb(m + n - 2, m - 1) <= 2 * 10**9


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # The most routes the guarantee allows: about 1.2 and 1.6 billion.
    yield [17, 18]
    yield [18, 17]
    yield [100, 7]
    yield [7, 100]
