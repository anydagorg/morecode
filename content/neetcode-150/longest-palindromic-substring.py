"""Longest Palindromic Substring: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["xyzzyq"],
    ["abacdc"],
    ["7G2"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a"],
    ["zz"],
    ["ab"],
    # The case of a letter matters.
    ["Aa"],
    ["abcba1221"],
    ["12321xyzzyx"],
    ["forgeeksskeegfor"],
]

ALPHABET = string.ascii_letters + string.digits


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(s) <= 1000 and all(c in ALPHABET for c in s)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # One character everywhere: the most palindromes a string can hold.
    yield ["a" * 1000]
    yield ["a" * 499 + "b" + "a" * 500]
    yield ["".join(rng.choice(ALPHABET) for _ in range(1000))]
    yield ["".join(rng.choice("ab") for _ in range(1000))]
    half = "".join(rng.choice(ALPHABET) for _ in range(500))
    yield [half + half[::-1]]
    # The only long palindrome is at the very end.
    yield ["".join(rng.choice(ALPHABET) for _ in range(800)) + "q" * 200]
