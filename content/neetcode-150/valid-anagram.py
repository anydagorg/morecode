"""Valid Anagram: the inputs of its cases (scripts/content/build_cases.py)."""

import re

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["listen", "silent"],
    ["cat", "cut"],
    ["aabb", "abbb"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "a"],
    ["a", "b"],
    # Different lengths, one a prefix of the other.
    ["ab", "abb"],
    ["abb", "ab"],
    # The same set of letters in different amounts.
    ["xxyz", "xyyz"],
    # Equal sums of letter codes, but not anagrams.
    ["ad", "bc"],
]


def valid(s, t) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return all(re.fullmatch(r"[a-z]{1,50000}", x) for x in (s, t))


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    letters = "abcdefghijklmnopqrstuvwxyz"
    s = "".join(rng.choices(letters, k=50_000))
    t = list(s)
    rng.shuffle(t)
    yield [s, "".join(t)]
    # One letter differs, so nothing short of counting every letter can tell.
    t[-1] = "a" if t[-1] != "a" else "b"
    yield [s, "".join(t)]
    yield ["a" * 49_999 + "b", "b" + "a" * 49_999]
