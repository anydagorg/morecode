"""Permutation in String: the inputs of its cases (scripts/content/build_cases.py)."""

from string import ascii_lowercase

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["abc", "xxcabyy"],
    ["aab", "abbcabcb"],
    ["hello", "he"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "a"],
    ["a", "b"],
    ["ab", "a"],
    ["abc", "cba"],
    ["abcd", "xxxxdcba"],
    ["abcd", "dcbaxxxx"],
    # The right letters, but not in a row.
    ["abc", "abxc"],
    # The right set of letters with the wrong counts.
    ["aabc", "abcc"],
    ["z", "abcdefghijklmnopqrstuvwxyz"],
]


def valid(s1, s2) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    letters = set(ascii_lowercase)
    return all(1 <= len(s) <= 10**4 and set(s) <= letters for s in (s1, s2))


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    n = 10**4
    # Every window is one letter short of a match, or only the last one matches.
    yield ["a" * (n // 2) + "b", "a" * n]
    yield ["a" * (n // 2) + "b", "a" * (n - 1) + "b"]
    # A shuffled copy at the very end of a long random string.
    s1 = "".join(rng.choices("abcde", k=n // 2))
    head = "".join(rng.choices("abcde", k=n // 2))
    yield [s1, head + "".join(rng.sample(s1, len(s1)))]
    yield [s1 + "z", head + "".join(rng.sample(s1, len(s1)))]
    # s1 as long as s2.
    s1 = "".join(rng.choices(ascii_lowercase, k=n))
    yield [s1, "".join(rng.sample(s1, n))]
