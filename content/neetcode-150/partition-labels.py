"""Partition Labels: the inputs of its cases (scripts/content/build_cases.py)."""

from string import ascii_lowercase

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["xyxzzywvwv"],
    ["abcd"],
    ["kmmmk"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a"],
    ["zz"],
    [ascii_lowercase],
    ["a" * 500],
    # Each letter overlaps the next, so there is no cut at all.
    ["abacbdcedfeghfgh"],
    # Separate blocks, one per letter.
    ["".join(c * 5 for c in ascii_lowercase)],
]


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(s) <= 500 and all(c in ascii_lowercase for c in s)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield ["".join(rng.choice(ascii_lowercase) for _ in range(500))]
    # The first letter comes back at the very end.
    yield ["a" + "".join(rng.choice(ascii_lowercase[1:]) for _ in range(498)) + "a"]
    # Many pieces: each letter keeps to its own stretch.
    yield [
        "".join(c + "".join(rng.choice(c) for _ in range(18)) for c in ascii_lowercase)
    ]
