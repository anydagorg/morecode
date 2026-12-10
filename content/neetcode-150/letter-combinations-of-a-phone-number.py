"""Letter Combinations of a Phone Number: the inputs of its cases (scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["58"],
    ["7"],
    [""],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["2"],
    ["9"],
    ["22"],
    ["234"],
]


def valid(digits) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return len(digits) <= 4 and all(c in "23456789" for c in digits)


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    yield ["7979"]
    yield ["9999"]
    yield ["".join(rng.choice("23456789") for _ in range(4))]
