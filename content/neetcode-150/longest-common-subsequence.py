"""Longest Common Subsequence: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["stripe", "tire"],
    ["planet", "planet"],
    ["dog", "cat"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "a"],
    ["a", "b"],
    ["a", "bbbab"],
    ["aaaa", "aa"],
    ["abc", "cba"],
    # Matching the earliest letter first loses the longer answer.
    ["xabc", "abcx"],
]


def valid(text1, text2) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return all(
        1 <= len(t) <= 1000 and all(c in string.ascii_lowercase for c in t)
        for t in (text1, text2)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def word(letters: str, size: int = 1000) -> str:
        return "".join(rng.choice(letters) for _ in range(size))

    yield [word(string.ascii_lowercase), word(string.ascii_lowercase)]
    yield [word("ab"), word("ab")]
    # Nothing in common, so every branch of a recursion fails.
    yield ["a" * 1000, "b" * 1000]
    yield ["a" * 1000, "a" * 1000]
    yield [word(string.ascii_lowercase), word(string.ascii_lowercase, 1)]
