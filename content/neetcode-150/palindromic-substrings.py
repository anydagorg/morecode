"""Palindromic Substrings: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["level"],
    ["xyz"],
    ["abba"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a"],
    ["aa"],
    ["ab"],
    ["abababa"],
    ["abcdefghijklmnopqrstuvwxyz"],
]


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(s) <= 1000 and all(c in string.ascii_lowercase for c in s)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # One character everywhere: every substring is a palindrome (500500 of them).
    yield ["a" * 1000]
    yield ["ab" * 500]
    yield ["".join(rng.choice(string.ascii_lowercase) for _ in range(1000))]
    yield ["".join(rng.choice("ab") for _ in range(1000))]
