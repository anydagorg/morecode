"""Valid Palindrome: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["Step on no pets!"],
    ["open a door"],
    [":- "],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [" "],
    ["a"],
    ["ab"],
    ["Aa"],
    # Digits count, and "0" and "P" are 32 codes apart, as "a" and "A" are.
    ["0P"],
    ["1a2"],
    ["12 321"],
    # An underscore is not a letter or a digit.
    ["ab_a"],
    ["a_"],
    # Characters whose codes are 32 apart without being a letter's two cases.
    ["[a{"],
    ["@x`"],
    ["\\\"'.,"],
]


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(s) <= 2 * 10**5 and all(" " <= c <= "~" for c in s)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    half = "".join(
        rng.choices(string.ascii_letters + string.digits + " ,.:;!?-", k=60_000)
    )
    yield [half + half[::-1].swapcase()]
    # The only mismatch is in the middle.
    yield [half + "ab" + half[::-1]]
    # Almost nothing but characters to skip.
    yield ["a" + "," * 100_000 + "a"]
    yield ["." * 120_000]
