"""Longest Repeating Character Replacement: the inputs of its cases."""

from string import ascii_uppercase

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["XYYXY", 1],
    ["QRSTU", 0],
    ["MNMN", 2],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["A", 0],
    ["A", 1],
    ["AAAA", 0],
    ["AAAA", 4],
    ["ABCDE", 5],
    # The best window is at the end, after another letter was ahead.
    ["AAABBCBBBB", 1],
    # The letter to keep is not at either end of the window.
    ["BAAAB", 2],
    ["ZZZYZZZ", 1],
]


def valid(s, k) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(s) <= 10**5
        and all(c in ascii_uppercase for c in s)
        and 0 <= k <= len(s)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield ["".join(rng.choices(ascii_uppercase, k=100_000)), 500]
    yield ["".join(rng.choices("AB", k=100_000)), 1_000]
    # One letter throughout: the window grows to the whole string.
    yield ["A" * 100_000, 0]
    # Blocks of different letters, with a longer one near the end.
    blocks = "".join(c * 3_000 for c in ascii_uppercase) + "Q" * 9_000 + "B" * 3_000
    yield [blocks, 2_000]
