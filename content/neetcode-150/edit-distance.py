"""Edit Distance: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["sunday", "saturday"],
    ["flaw", "lawn"],
    ["plant", ""],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["", ""],
    ["", "a"],
    ["a", "a"],
    ["a", "b"],
    # Matching position by position costs more than shifting by one.
    ["abcdef", "bcdefa"],
]


def valid(word1, word2) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        len(word1) <= 500
        and len(word2) <= 500
        and all(c in string.ascii_lowercase for c in word1 + word2)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""

    def word(letters, n=500):
        return "".join(rng.choice(letters) for _ in range(n))

    yield [word(string.ascii_lowercase), word(string.ascii_lowercase)]
    # Nothing in common: no step is free, so every branch is explored.
    yield ["a" * 500, "b" * 500]
    a = word("abcd")
    yield [a, a[1:] + "d"]
    yield [word("ab"), word("ab")]
    yield [word(string.ascii_lowercase), ""]
