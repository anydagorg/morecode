"""Regular Expression Matching: the inputs of its cases (scripts/content/build_cases.py)."""

import re
import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["abbbc", "ab*c"],
    ["abc", "a.*d"],
    ["cat", "c.t*s*"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "a"],
    ["a", "."],
    ["a", "b"],
    ["a", "a*"],
    # The rest of the pattern must be able to match nothing.
    ["a", "ab*c*"],
    ["a", ".*..a*"],
    ["aaa", "a*a"],
    ["ab", ".*c"],
]


def valid(s, p) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(s) <= 20
        and 1 <= len(p) <= 20
        and all(c in string.ascii_lowercase for c in s)
        # Letters and dots, each optionally followed by one star.
        and re.fullmatch(r"(?:[a-z.]\*?)+", p) is not None
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Millions of ways to share the a's among the stars, all of them failing.
    yield ["a" * 20, "a*" * 9 + "b"]
    yield ["a" * 19 + "b", "a*" * 10]
    yield ["a" * 20, "a*" * 10]
    yield ["a" * 20, ".*" * 9 + "b"]
    s = "".join(rng.choice("ab") for _ in range(20))
    yield [s, ".*a*b*.*a*b*.*ab*.."]
    yield [s, "." * 20]
