"""Palindrome Partitioning: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["noon"],
    ["xxy"],
    ["abc"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["z"],
    ["aa"],
    ["racecar"],
    ["abacaba"],
    ["abcdefghijklmnop"],
]


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return 1 <= len(s) <= 16 and all("a" <= c <= "z" for c in s)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # Sixteen equal letters would make 32,768 answers, over the size cap: twelve make 2,048.
    yield ["a" * 12]
    yield ["ab" * 8]
    yield ["aaaaaabbbbbbb"]
    yield ["aaaaaaaaabcdefgh"]
    yield ["".join(rng.choice("ab") for _ in range(16))]
