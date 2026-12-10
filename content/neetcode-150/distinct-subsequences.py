"""Distinct Subsequences: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["banana", "ban"],
    ["aaaa", "aa"],
    ["abc", "acb"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "a"],
    ["a", "b"],
    ["a", "aa"],
    # Upper and lower case are different letters.
    ["AaAa", "Aa"],
    ["abc", "abc"],
]


def valid(s, t) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not (1 <= len(s) <= 1000 and 1 <= len(t) <= 1000):
        return False
    if not all(c in string.ascii_letters for c in s + t):
        return False
    # The guarantee: the answer fits in a signed 32-bit integer.
    ways = [1] + [0] * len(t)
    for a in s:
        for j in range(len(t), 0, -1):
            if a == t[j - 1]:
                ways[j] += ways[j - 1]
    return ways[len(t)] < 2**31


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    s = "".join(rng.choice(string.ascii_letters) for _ in range(1000))
    yield [s, s]
    yield [s, s[::2]]
    # About 166 million ways: far too many to enumerate one by one.
    yield ["a" * 1000, "aaa"]
    # No way at all, which only shows at the last character of t.
    yield [s.replace("z", "y"), s.replace("z", "y")[:499] + "z"]
