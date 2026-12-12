"""Decode Ways: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["1212"],
    ["2101"],
    ["100"],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["0"],
    ["7"],
    ["10"],
    ["26"],
    ["27"],
    ["06"],
    ["30"],
    ["110"],
    ["2002"],
]


def readings(s: str) -> int:
    """How many ways `s` reads, counted prefix by prefix."""
    ways = [1] + [0] * len(s)
    for i in range(1, len(s) + 1):
        if s[i - 1] != "0":
            ways[i] += ways[i - 1]
        if i > 1 and s[i - 2] != "0" and int(s[i - 2 : i]) <= 26:
            ways[i] += ways[i - 2]
    return ways[-1]


def valid(s) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    if not 1 <= len(s) <= 100 or any(c not in "0123456789" for c in s):
        return False
    return readings(s) < 2**31


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # 44 ones give 1134903170 readings, near the 32-bit limit; plain recursion visits them all.
    yield ["1" * 44]
    # Zeros split the ones into blocks: 55**5 readings, over the whole length.
    yield [("1" * 10 + "0") * 5 + "3" * 45]
    yield ["".join(rng.choice("3456789") for _ in range(100))]
    yield ["10" * 50]
    # Unreadable only because of the very last digits.
    yield ["1" * 40 + "7" * 58 + "00"]
